import { randomUUID } from "node:crypto";
import { BookingStatus, Prisma } from "@prisma/client";
import { DateTime } from "luxon";
import {
  APPOINTMENT_CANCELLED_TOPIC,
  APPOINTMENT_CREATED_TOPIC,
  buildAppointmentCancelledEvent,
  buildAppointmentCreatedEvent,
} from "@/events/contracts";
import { invalidateAvailabilityDate } from "@/infrastructure/valkey/cache";
import {
  claimIdempotencyInProgress,
  clearIdempotencyKey,
  getIdempotencyRecord,
  storeCompletedIdempotency,
} from "@/infrastructure/valkey/idempotency";
import { acquireSlotLock, releaseSlotLock } from "@/infrastructure/valkey/lock";
import { appointmentsService } from "@/modules/appointments/appointments.service";
import { availabilityService } from "@/modules/availability/availability.service";
import {
  bookingsRepository,
  type BookingWithDetails,
  type BookingWithFullHistory,
} from "@/modules/bookings/bookings.repository";
import type { BookingDto, DashboardOverviewDto } from "@/modules/bookings/bookings.types";
import {
  cancelBookingSchema,
  createPublicBookingSchema,
  listBookingsQuerySchema,
  rescheduleBookingSchema,
  type CancelBookingInput,
  type CreatePublicBookingInput,
  type RescheduleBookingInput,
} from "@/modules/bookings/bookings.validation";
import { usersService } from "@/modules/users/users.service";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/shared/errors/app-error";
import { logger } from "@/shared/utils/logger";

function mapBookingToDto(
  record: BookingWithDetails | BookingWithFullHistory,
): BookingDto {
  const dto: BookingDto = {
    id: record.id,
    hostId: record.hostId,
    appointmentTypeId: record.appointmentTypeId,
    appointmentTypeTitle: record.appointmentType.title,
    appointmentTypeColor: record.appointmentType.color,
    appointmentTypeDuration: record.appointmentType.durationMinutes,
    appointmentTypeLocation: record.appointmentType.location,
    hostName: record.host.profile?.fullName ?? "Host",
    hostUsername: record.host.profile?.username ?? "",
    hostTimeZone: record.host.profile?.timeZone ?? "UTC",
    guestName: record.guestName,
    guestEmail: record.guestEmail,
    guestNotes: record.guestNotes,
    guestTimeZone: record.guestTimeZone,
    startTime: record.startTime.toISOString(),
    endTime: record.endTime.toISOString(),
    status: record.status,
    cancellationReason: record.cancellationReason,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };

  if ("history" in record && Array.isArray(record.history)) {
    dto.history = record.history.map((h) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      changedBy: h.changedBy,
      note: h.note,
      createdAt: h.createdAt.toISOString(),
    }));
  }

  return dto;
}

function isPgConflictError(err: unknown): boolean {
  if (err instanceof Error && err.message === "SLOT_CONFLICT") return true;
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    // P2002 unique violation or P2004/raw exclusion constraint 23P01
    return err.code === "P2002" || err.message.includes("bookings_no_overlap");
  }
  return err instanceof Error && err.message.includes("23P01");
}

export const bookingsService = {
  async createPublicBooking(input: CreatePublicBookingInput): Promise<BookingDto> {
    const data = createPublicBookingSchema.parse(input);
    const host = await usersService.getPublicProfileByUsername(data.username);
    const appointmentType = await appointmentsService.getActivePublicAppointmentType(
      host.userId,
      data.appointmentTypeId,
    );

    const startDtUtc = DateTime.fromISO(data.startTime, { zone: "utc" });
    if (!startDtUtc.isValid) {
      throw new ValidationError("Invalid start time format");
    }

    const endDtUtc = startDtUtc.plus({ minutes: appointmentType.durationMinutes });
    const hostLocalDt = startDtUtc.setZone(host.timeZone);
    const hostLocalDate = hostLocalDt.toISODate()!;
    const hostLocalTime = hostLocalDt.toFormat("HH:mm");

    // 1. Idempotency check (Valkey fast path + PostgreSQL source of truth)
    if (data.idempotencyKey) {
      const cached = await getIdempotencyRecord(host.userId, data.idempotencyKey);
      if (cached?.status === "COMPLETED") {
        const existing = await bookingsRepository.findByIdWithDetails(cached.bookingId);
        if (existing) {
          return mapBookingToDto(existing);
        }
      }
      if (cached?.status === "IN_PROGRESS") {
        throw new ConflictError("A booking with this idempotency key is already in progress");
      }

      const existingInDb = await bookingsRepository.findByIdempotencyKey(data.idempotencyKey);
      if (existingInDb) {
        await storeCompletedIdempotency(host.userId, data.idempotencyKey, existingInDb.id);
        return mapBookingToDto(existingInDb);
      }

      const claimed = await claimIdempotencyInProgress(host.userId, data.idempotencyKey);
      if (!claimed) {
        throw new ConflictError("Duplicate submission detected; please wait a moment");
      }
    }

    // 2. Temporary atomic slot lock in Valkey
    const slotLock = await acquireSlotLock(host.userId, hostLocalDate, hostLocalTime);
    if (!slotLock.acquired) {
      if (data.idempotencyKey) {
        await clearIdempotencyKey(host.userId, data.idempotencyKey);
      }
      throw new ConflictError(
        "This time slot is currently reserved by another guest. Please pick another time.",
      );
    }

    try {
      // 3. Authoritative availability check (uncached from PostgreSQL)
      const calculated = await availabilityService.computeSlotsUncached({
        hostId: host.userId,
        date: hostLocalDate,
        durationMinutes: appointmentType.durationMinutes,
      });

      const requestedStartMs = startDtUtc.toMillis();
      const matchingSlot = calculated.slots.find(
        (slot) => DateTime.fromISO(slot.startTime).toMillis() === requestedStartMs,
      );

      if (!matchingSlot) {
        throw new ConflictError(
          calculated.unavailableReason ||
            "The selected time slot is no longer available. Please select another slot.",
        );
      }

      // 4. Transactional insert + outbox event in PostgreSQL
      const eventId = randomUUID();
      const eventPayload = buildAppointmentCreatedEvent(eventId, {
        bookingId: "pending",
        hostId: host.userId,
        guestEmail: data.guestEmail,
        appointmentTypeId: appointmentType.id,
        startTime: startDtUtc.toISO()!,
        endTime: endDtUtc.toISO()!,
      });

      const { booking, deduplicated } = await bookingsRepository.createBookingWithOutbox({
        hostId: host.userId,
        appointmentTypeId: appointmentType.id,
        guestName: data.guestName,
        guestEmail: data.guestEmail,
        guestNotes: data.guestNotes ?? null,
        guestTimeZone: data.guestTimeZone,
        startTime: startDtUtc.toJSDate(),
        endTime: endDtUtc.toJSDate(),
        bufferMinutes: host.bufferMinutes,
        idempotencyKey: data.idempotencyKey ?? null,
        outboxEvent: {
          eventId,
          topic: APPOINTMENT_CREATED_TOPIC,
          eventType: eventPayload.eventType,
          eventVersion: eventPayload.eventVersion,
          payload: eventPayload as unknown as Prisma.InputJsonValue,
        },
      });

      if (data.idempotencyKey) {
        await storeCompletedIdempotency(host.userId, data.idempotencyKey, booking.id);
      }

      if (!deduplicated) {
        await invalidateAvailabilityDate(host.userId, hostLocalDate);
        logger.info("Created booking with transactional outbox event", {
          service: "bookings-service",
          bookingId: booking.id,
          hostId: host.userId,
          eventId,
        });
      }

      return mapBookingToDto(booking);
    } catch (err) {
      if (data.idempotencyKey) {
        await clearIdempotencyKey(host.userId, data.idempotencyKey);
      }
      if (isPgConflictError(err)) {
        throw new ConflictError("This time slot was just booked by someone else.");
      }
      throw err;
    } finally {
      await releaseSlotLock(slotLock);
    }
  },

  async getPublicBookingConfirmation(
    username: string,
    bookingId: string,
  ): Promise<BookingDto> {
    const host = await usersService.getPublicProfileByUsername(username);
    const booking = await bookingsRepository.findByIdWithDetails(bookingId);
    if (!booking || booking.hostId !== host.userId) {
      throw new NotFoundError("Booking confirmation not found");
    }
    return mapBookingToDto(booking);
  },

  async listHostBookings(hostId: string, status?: string): Promise<BookingDto[]> {
    const parsed = listBookingsQuerySchema.parse(status ? { status } : {});
    const rows = await bookingsRepository.listByHost(hostId, parsed.status);
    return rows.map(mapBookingToDto);
  },

  async getHostBookingDetails(hostId: string, bookingId: string): Promise<BookingDto> {
    const booking = await bookingsRepository.findByIdWithDetails(bookingId);
    if (!booking) {
      throw new NotFoundError("Booking not found");
    }
    if (booking.hostId !== hostId) {
      throw new ForbiddenError("You do not have access to this booking");
    }
    return mapBookingToDto(booking);
  },

  async confirmBooking(hostId: string, bookingId: string): Promise<BookingDto> {
    const booking = await bookingsRepository.findByIdWithDetails(bookingId);
    if (!booking) throw new NotFoundError("Booking not found");
    if (booking.hostId !== hostId) throw new ForbiddenError("Access denied");

    if (booking.status === BookingStatus.CONFIRMED) {
      return mapBookingToDto(booking);
    }
    if (booking.status !== BookingStatus.PENDING) {
      throw new ConflictError(`Cannot confirm a booking with status ${booking.status}`);
    }

    const updated = await bookingsRepository.updateStatusWithHistory({
      bookingId: booking.id,
      fromStatus: booking.status,
      toStatus: BookingStatus.CONFIRMED,
      changedBy: "HOST",
      note: "Booking confirmed by host",
    });

    return mapBookingToDto(updated);
  },

  async completeBooking(hostId: string, bookingId: string): Promise<BookingDto> {
    const booking = await bookingsRepository.findByIdWithDetails(bookingId);
    if (!booking) throw new NotFoundError("Booking not found");
    if (booking.hostId !== hostId) throw new ForbiddenError("Access denied");

    if (booking.status === BookingStatus.COMPLETED) {
      return mapBookingToDto(booking);
    }
    if (
      booking.status !== BookingStatus.CONFIRMED &&
      booking.status !== BookingStatus.PENDING
    ) {
      throw new ConflictError(`Cannot complete a booking with status ${booking.status}`);
    }

    const updated = await bookingsRepository.updateStatusWithHistory({
      bookingId: booking.id,
      fromStatus: booking.status,
      toStatus: BookingStatus.COMPLETED,
      changedBy: "HOST",
      note: "Marked as completed by host",
    });

    return mapBookingToDto(updated);
  },

  async cancelBooking(
    hostId: string,
    bookingId: string,
    input: CancelBookingInput = {},
  ): Promise<BookingDto> {
    const data = cancelBookingSchema.parse(input);
    const booking = await bookingsRepository.findByIdWithDetails(bookingId);
    if (!booking) throw new NotFoundError("Booking not found");
    if (booking.hostId !== hostId) throw new ForbiddenError("Access denied");

    if (booking.status === BookingStatus.CANCELLED) {
      return mapBookingToDto(booking);
    }
    if (booking.status === BookingStatus.COMPLETED) {
      throw new ConflictError("Completed bookings cannot be cancelled");
    }

    const eventId = randomUUID();
    const cancelEvent = buildAppointmentCancelledEvent(eventId, {
      bookingId: booking.id,
      hostId: booking.hostId,
      guestEmail: booking.guestEmail,
      appointmentTypeId: booking.appointmentTypeId,
      startTime: booking.startTime.toISOString(),
      endTime: booking.endTime.toISOString(),
      cancelledBy: "HOST",
      reason: data.reason ?? null,
    });

    const updated = await bookingsRepository.updateStatusWithHistory({
      bookingId: booking.id,
      fromStatus: booking.status,
      toStatus: BookingStatus.CANCELLED,
      changedBy: "HOST",
      note: data.reason ? `Cancelled by host: ${data.reason}` : "Cancelled by host",
      cancellationReason: data.reason ?? null,
      outboxEvent: {
        eventId,
        topic: APPOINTMENT_CANCELLED_TOPIC,
        eventType: cancelEvent.eventType,
        eventVersion: cancelEvent.eventVersion,
        payload: cancelEvent as unknown as Prisma.InputJsonValue,
      },
    });

    const hostZone = booking.host.profile?.timeZone ?? "UTC";
    const localDate = DateTime.fromJSDate(booking.startTime, { zone: hostZone }).toISODate();
    if (localDate) {
      await invalidateAvailabilityDate(hostId, localDate);
    }

    logger.info("Cancelled booking with transactional outbox event", {
      service: "bookings-service",
      bookingId: booking.id,
      eventId,
    });

    return mapBookingToDto(updated);
  },

  async rescheduleBooking(
    hostId: string,
    bookingId: string,
    input: RescheduleBookingInput,
  ): Promise<BookingDto> {
    const data = rescheduleBookingSchema.parse(input);
    const booking = await bookingsRepository.findByIdWithDetails(bookingId);
    if (!booking) throw new NotFoundError("Booking not found");
    if (booking.hostId !== hostId) throw new ForbiddenError("Access denied");

    if (
      booking.status !== BookingStatus.CONFIRMED &&
      booking.status !== BookingStatus.PENDING
    ) {
      throw new ConflictError(`Cannot reschedule a ${booking.status.toLowerCase()} booking`);
    }

    const host = await usersService.getHostProfile(hostId);
    const newStartUtc = DateTime.fromISO(data.startTime, { zone: "utc" });
    if (!newStartUtc.isValid) {
      throw new ValidationError("Invalid new start time");
    }

    const newEndUtc = newStartUtc.plus({
      minutes: booking.appointmentType.durationMinutes,
    });
    const newHostLocal = newStartUtc.setZone(host.timeZone);
    const newLocalDate = newHostLocal.toISODate()!;
    const newLocalTime = newHostLocal.toFormat("HH:mm");

    const lock = await acquireSlotLock(hostId, newLocalDate, newLocalTime);
    if (!lock.acquired) {
      throw new ConflictError("Target slot is currently locked by another booking attempt");
    }

    try {
      const calculated = await availabilityService.computeSlotsUncached({
        hostId,
        date: newLocalDate,
        durationMinutes: booking.appointmentType.durationMinutes,
        excludeBookingId: booking.id,
      });

      const match = calculated.slots.find(
        (s) => DateTime.fromISO(s.startTime).toMillis() === newStartUtc.toMillis(),
      );
      if (!match) {
        throw new ConflictError(
          calculated.unavailableReason || "Requested reschedule slot is not available",
        );
      }

      const oldLocalDate = DateTime.fromJSDate(booking.startTime, {
        zone: host.timeZone,
      }).toISODate();

      const updated = await bookingsRepository.rescheduleBooking({
        bookingId: booking.id,
        hostId,
        startTime: newStartUtc.toJSDate(),
        endTime: newEndUtc.toJSDate(),
        bufferMinutes: host.bufferMinutes,
        currentStatus: booking.status,
        note: data.note
          ? `Rescheduled to ${newHostLocal.toFormat("yyyy-MM-dd HH:mm")} (${host.timeZone}): ${data.note}`
          : `Rescheduled to ${newHostLocal.toFormat("yyyy-MM-dd HH:mm")} (${host.timeZone})`,
      });

      if (oldLocalDate) {
        await invalidateAvailabilityDate(hostId, oldLocalDate);
      }
      await invalidateAvailabilityDate(hostId, newLocalDate);

      return mapBookingToDto(updated);
    } catch (err) {
      if (isPgConflictError(err)) {
        throw new ConflictError("The new slot conflicts with an existing booking");
      }
      throw err;
    } finally {
      await releaseSlotLock(lock);
    }
  },

  async getDashboardOverview(hostId: string): Promise<DashboardOverviewDto> {
    const [profile, metrics] = await Promise.all([
      usersService.getHostProfile(hostId),
      bookingsRepository.getDashboardMetrics(hostId, new Date()),
    ]);

    return {
      stats: metrics.stats,
      recentActivity: metrics.recentActivity.map(mapBookingToDto),
      hostProfile: {
        fullName: profile.fullName,
        username: profile.username,
        timeZone: profile.timeZone,
      },
    };
  },
};
