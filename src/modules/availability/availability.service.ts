import { DateTime } from "luxon";
import {
  getCachedAvailability,
  invalidateAllHostAvailability,
  invalidateAvailabilityDate,
  invalidateProfileCache,
  setCachedAvailability,
} from "@/infrastructure/valkey/cache";
import { appointmentsService } from "@/modules/appointments/appointments.service";
import { availabilityRepository } from "@/modules/availability/availability.repository";
import type {
  AvailabilityConfigDto,
  CalculatedSlotsResult,
  UnavailableDateDto,
} from "@/modules/availability/availability.types";
import {
  createUnavailableDateSchema,
  publicSlotsQuerySchema,
  updateAvailabilitySchema,
  type CreateUnavailableDateInput,
  type UpdateAvailabilityInput,
} from "@/modules/availability/availability.validation";
import { calculateAvailableSlots } from "@/modules/availability/slot-calculator";
import { usersService } from "@/modules/users/users.service";
import { ForbiddenError, NotFoundError } from "@/shared/errors/app-error";

export const availabilityService = {
  async getHostAvailability(hostId: string): Promise<AvailabilityConfigDto> {
    const { profile, rules, breaks, unavailableDates } =
      await availabilityRepository.getHostAvailabilityBundle(hostId);

    if (!profile) {
      throw new NotFoundError("Host profile not found");
    }

    const ruleMap = new Map(rules.map((r) => [r.dayOfWeek, r]));
    const normalizedRules = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => {
      const existing = ruleMap.get(dayOfWeek);
      if (existing) {
        return {
          dayOfWeek: existing.dayOfWeek,
          isEnabled: existing.isEnabled,
          startTime: existing.startTime,
          endTime: existing.endTime,
        };
      }
      return {
        dayOfWeek,
        isEnabled: dayOfWeek >= 1 && dayOfWeek <= 5,
        startTime: "09:00",
        endTime: "17:00",
      };
    });

    return {
      timeZone: profile.timeZone,
      defaultSlotMinutes: profile.defaultSlotMinutes,
      bufferMinutes: profile.bufferMinutes,
      minAdvanceMinutes: profile.minAdvanceMinutes,
      maxAdvanceDays: profile.maxAdvanceDays,
      rules: normalizedRules,
      breaks: breaks.map((b) => ({
        id: b.id,
        dayOfWeek: b.dayOfWeek,
        label: b.label,
        startTime: b.startTime,
        endTime: b.endTime,
      })),
      unavailableDates: unavailableDates.map((d) => ({
        id: d.id,
        date: d.date,
        reason: d.reason,
      })),
    };
  },

  async updateHostAvailability(
    hostId: string,
    input: UpdateAvailabilityInput,
  ): Promise<AvailabilityConfigDto> {
    const data = updateAvailabilitySchema.parse(input);
    const hostProfile = await usersService.getHostProfile(hostId);

    await availabilityRepository.saveAvailabilityConfig(hostId, data);

    await Promise.all([
      invalidateAllHostAvailability(hostId),
      invalidateProfileCache(hostProfile.username),
    ]);

    return this.getHostAvailability(hostId);
  },

  async addUnavailableDate(
    hostId: string,
    input: CreateUnavailableDateInput,
  ): Promise<UnavailableDateDto> {
    const data = createUnavailableDateSchema.parse(input);
    const created = await availabilityRepository.upsertUnavailableDate(
      hostId,
      data.date,
      data.reason ?? null,
    );

    await invalidateAvailabilityDate(hostId, data.date);

    return {
      id: created.id,
      date: created.date,
      reason: created.reason,
    };
  },

  async removeUnavailableDate(hostId: string, unavailableDateId: string): Promise<void> {
    const existing = await availabilityRepository.findUnavailableDateById(unavailableDateId);
    if (!existing) {
      throw new NotFoundError("Unavailable date entry not found");
    }
    if (existing.hostId !== hostId) {
      throw new ForbiddenError("You cannot modify another host's unavailable dates");
    }

    await availabilityRepository.deleteUnavailableDate(unavailableDateId);
    await invalidateAvailabilityDate(hostId, existing.date);
  },

  async getPublicAvailableSlots(params: {
    username: string;
    appointmentTypeId: string;
    date: string;
  }): Promise<CalculatedSlotsResult> {
    const query = publicSlotsQuerySchema.parse(params);
    const host = await usersService.getPublicProfileByUsername(query.username);
    const appointmentType = await appointmentsService.getActivePublicAppointmentType(
      host.userId,
      query.appointmentTypeId,
    );

    const cached = await getCachedAvailability<CalculatedSlotsResult>(
      host.userId,
      query.date,
      appointmentType.id,
    );

    if (cached) {
      const minStartMs = Date.now() + host.minAdvanceMinutes * 60_000;
      const filteredSlots = cached.slots.filter(
        (s) => new Date(s.startTime).getTime() >= minStartMs,
      );
      return {
        ...cached,
        slots: filteredSlots,
        unavailableReason:
          cached.unavailableReason ??
          (filteredSlots.length === 0 ? "No available time slots on this date" : null),
        cacheHit: true,
      };
    }

    const result = await this.computeSlotsUncached({
      hostId: host.userId,
      date: query.date,
      durationMinutes: appointmentType.durationMinutes,
    });

    await setCachedAvailability(host.userId, query.date, appointmentType.id, result);
    return { ...result, cacheHit: false };
  },

  async computeSlotsUncached(params: {
    hostId: string;
    date: string;
    durationMinutes: number;
    excludeBookingId?: string;
  }): Promise<CalculatedSlotsResult> {
    const { profile, rules, breaks, unavailableDates } =
      await availabilityRepository.getHostAvailabilityBundle(params.hostId);

    if (!profile) {
      throw new NotFoundError("Host profile not found");
    }

    const dayStart = DateTime.fromISO(params.date, { zone: profile.timeZone }).startOf("day");
    if (!dayStart.isValid) {
      return {
        date: params.date,
        hostTimeZone: profile.timeZone,
        durationMinutes: params.durationMinutes,
        slots: [],
        unavailableReason: "Invalid date",
      };
    }

    const dayEnd = dayStart.endOf("day");
    const bufferPaddingMinutes = Math.max(0, profile.bufferMinutes);

    // Fetch existing bookings slightly outside day bounds to honor cross-midnight buffer
    const existingBookings = await availabilityRepository.findActiveBookingsInWindow(
      params.hostId,
      dayStart.minus({ minutes: bufferPaddingMinutes }).toUTC().toJSDate(),
      dayEnd.plus({ minutes: bufferPaddingMinutes }).toUTC().toJSDate(),
    );

    const filteredBookings = params.excludeBookingId
      ? existingBookings.filter((b) => b.id !== params.excludeBookingId)
      : existingBookings;

    const targetDayOfWeek = dayStart.weekday % 7;
    const rule = rules.find((r) => r.dayOfWeek === targetDayOfWeek) ?? null;
    const unavailable = unavailableDates.find((d) => d.date === params.date) ?? null;

    const calculated = calculateAvailableSlots({
      date: params.date,
      hostTimeZone: profile.timeZone,
      durationMinutes: params.durationMinutes,
      bufferMinutes: profile.bufferMinutes,
      minAdvanceMinutes: profile.minAdvanceMinutes,
      maxAdvanceDays: profile.maxAdvanceDays,
      rule: rule
        ? {
            isEnabled: rule.isEnabled,
            startTime: rule.startTime,
            endTime: rule.endTime,
          }
        : null,
      breaks: breaks.map((b) => ({
        dayOfWeek: b.dayOfWeek,
        startTime: b.startTime,
        endTime: b.endTime,
      })),
      isDateMarkedUnavailable: Boolean(unavailable),
      unavailableDateReason: unavailable?.reason ?? null,
      existingBookings: filteredBookings,
    });

    return {
      date: params.date,
      hostTimeZone: profile.timeZone,
      durationMinutes: params.durationMinutes,
      slots: calculated.slots,
      unavailableReason: calculated.unavailableReason,
    };
  },
};
