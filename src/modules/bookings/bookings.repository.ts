import { BookingStatus, OutboxStatus, Prisma } from "@prisma/client";
import { getPrisma } from "@/infrastructure/postgres/prisma";

const bookingWithDetailsInclude = {
  appointmentType: {
    select: {
      title: true,
      color: true,
      durationMinutes: true,
      location: true,
    },
  },
  host: {
    select: {
      profile: {
        select: {
          fullName: true,
          username: true,
          timeZone: true,
        },
      },
    },
  },
} satisfies Prisma.BookingInclude;

export type BookingWithDetails = Prisma.BookingGetPayload<{
  include: typeof bookingWithDetailsInclude;
}>;

export type BookingWithFullHistory = Prisma.BookingGetPayload<{
  include: typeof bookingWithDetailsInclude & {
    history: { orderBy: { createdAt: "asc" } };
  };
}>;

export const bookingsRepository = {
  async findByIdWithDetails(id: string): Promise<BookingWithFullHistory | null> {
    const prisma = getPrisma();
    return prisma.booking.findUnique({
      where: { id },
      include: {
        ...bookingWithDetailsInclude,
        history: { orderBy: { createdAt: "asc" } },
      },
    });
  },

  async findByIdempotencyKey(idempotencyKey: string): Promise<BookingWithDetails | null> {
    const prisma = getPrisma();
    return prisma.booking.findUnique({
      where: { idempotencyKey },
      include: bookingWithDetailsInclude,
    });
  },

  async listByHost(hostId: string, status?: BookingStatus): Promise<BookingWithDetails[]> {
    const prisma = getPrisma();
    return prisma.booking.findMany({
      where: {
        hostId,
        ...(status ? { status } : {}),
      },
      include: bookingWithDetailsInclude,
      orderBy: { startTime: "desc" },
    });
  },

  async getDashboardMetrics(hostId: string, now: Date) {
    const prisma = getPrisma();
    const [
      totalAppointments,
      upcomingAppointments,
      completedAppointments,
      cancelledAppointments,
      pendingAppointments,
      activeAppointmentTypes,
      recentActivity,
    ] = await Promise.all([
      prisma.booking.count({ where: { hostId } }),
      prisma.booking.count({
        where: {
          hostId,
          status: { in: [BookingStatus.CONFIRMED, BookingStatus.PENDING] },
          startTime: { gte: now },
        },
      }),
      prisma.booking.count({
        where: { hostId, status: BookingStatus.COMPLETED },
      }),
      prisma.booking.count({
        where: { hostId, status: BookingStatus.CANCELLED },
      }),
      prisma.booking.count({
        where: { hostId, status: BookingStatus.PENDING },
      }),
      prisma.appointmentType.count({
        where: { hostId, isActive: true },
      }),
      prisma.booking.findMany({
        where: { hostId },
        include: bookingWithDetailsInclude,
        orderBy: { createdAt: "desc" },
        take: 6,
      }),
    ]);

    return {
      stats: {
        totalAppointments,
        upcomingAppointments,
        completedAppointments,
        cancelledAppointments,
        pendingAppointments,
        activeAppointmentTypes,
      },
      recentActivity,
    };
  },

  async createBookingWithOutbox(params: {
    hostId: string;
    appointmentTypeId: string;
    guestName: string;
    guestEmail: string;
    guestNotes: string | null;
    guestTimeZone: string;
    startTime: Date;
    endTime: Date;
    bufferMinutes: number;
    idempotencyKey: string | null;
    outboxEvent: {
      eventId: string;
      topic: string;
      eventType: string;
      eventVersion: number;
      payload: Prisma.InputJsonValue;
    };
  }): Promise<{ booking: BookingWithDetails; deduplicated: boolean }> {
    const prisma = getPrisma();
    const bufferMs = Math.max(0, params.bufferMinutes) * 60_000;
    const windowStart = new Date(params.startTime.getTime() - bufferMs);
    const windowEnd = new Date(params.endTime.getTime() + bufferMs);

    return prisma.$transaction(async (tx) => {
      // Lock host profile row to serialize concurrent booking writes per host
      await tx.$queryRaw`SELECT id FROM user_profiles WHERE user_id = ${params.hostId} FOR UPDATE`;

      if (params.idempotencyKey) {
        const existingByKey = await tx.booking.findUnique({
          where: { idempotencyKey: params.idempotencyKey },
          include: bookingWithDetailsInclude,
        });
        if (existingByKey) {
          return { booking: existingByKey, deduplicated: true };
        }
      }

      const overlap = await tx.booking.findFirst({
        where: {
          hostId: params.hostId,
          status: { in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
          startTime: { lt: windowEnd },
          endTime: { gt: windowStart },
        },
        select: { id: true },
      });

      if (overlap) {
        throw new Error("SLOT_CONFLICT");
      }

      const created = await tx.booking.create({
        data: {
          hostId: params.hostId,
          appointmentTypeId: params.appointmentTypeId,
          guestName: params.guestName,
          guestEmail: params.guestEmail,
          guestNotes: params.guestNotes,
          guestTimeZone: params.guestTimeZone,
          startTime: params.startTime,
          endTime: params.endTime,
          status: BookingStatus.CONFIRMED,
          idempotencyKey: params.idempotencyKey,
          history: {
            create: {
              fromStatus: null,
              toStatus: BookingStatus.CONFIRMED,
              changedBy: "GUEST",
              note: "Appointment booked by guest",
            },
          },
        },
        include: bookingWithDetailsInclude,
      });

      const payloadObj = params.outboxEvent.payload as Record<string, unknown>;
      const dataObj = (payloadObj.data ?? {}) as Record<string, unknown>;

      await tx.outboxEvent.create({
        data: {
          eventId: params.outboxEvent.eventId,
          aggregateType: "BOOKING",
          aggregateId: created.id,
          topic: params.outboxEvent.topic,
          eventType: params.outboxEvent.eventType,
          eventVersion: params.outboxEvent.eventVersion,
          payload: {
            ...payloadObj,
            data: {
              ...dataObj,
              bookingId: created.id,
            },
          } as Prisma.InputJsonValue,
          status: OutboxStatus.PENDING,
        },
      });

      return { booking: created, deduplicated: false };
    });
  },

  async updateStatusWithHistory(params: {
    bookingId: string;
    fromStatus: BookingStatus;
    toStatus: BookingStatus;
    changedBy: string;
    note: string | null;
    cancellationReason?: string | null;
    outboxEvent?: {
      eventId: string;
      topic: string;
      eventType: string;
      eventVersion: number;
      payload: Prisma.InputJsonValue;
    };
  }): Promise<BookingWithDetails> {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      const updated = await tx.booking.update({
        where: { id: params.bookingId },
        data: {
          status: params.toStatus,
          ...(params.cancellationReason !== undefined
            ? { cancellationReason: params.cancellationReason }
            : {}),
          history: {
            create: {
              fromStatus: params.fromStatus,
              toStatus: params.toStatus,
              changedBy: params.changedBy,
              note: params.note,
            },
          },
        },
        include: bookingWithDetailsInclude,
      });

      if (params.outboxEvent) {
        await tx.outboxEvent.create({
          data: {
            eventId: params.outboxEvent.eventId,
            aggregateType: "BOOKING",
            aggregateId: updated.id,
            topic: params.outboxEvent.topic,
            eventType: params.outboxEvent.eventType,
            eventVersion: params.outboxEvent.eventVersion,
            payload: params.outboxEvent.payload,
            status: OutboxStatus.PENDING,
          },
        });
      }

      return updated;
    });
  },

  async rescheduleBooking(params: {
    bookingId: string;
    hostId: string;
    startTime: Date;
    endTime: Date;
    bufferMinutes: number;
    currentStatus: BookingStatus;
    note: string;
  }): Promise<BookingWithDetails> {
    const prisma = getPrisma();
    const bufferMs = Math.max(0, params.bufferMinutes) * 60_000;
    const windowStart = new Date(params.startTime.getTime() - bufferMs);
    const windowEnd = new Date(params.endTime.getTime() + bufferMs);

    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM user_profiles WHERE user_id = ${params.hostId} FOR UPDATE`;

      const overlap = await tx.booking.findFirst({
        where: {
          hostId: params.hostId,
          id: { not: params.bookingId },
          status: { in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
          startTime: { lt: windowEnd },
          endTime: { gt: windowStart },
        },
        select: { id: true },
      });

      if (overlap) {
        throw new Error("SLOT_CONFLICT");
      }

      return tx.booking.update({
        where: { id: params.bookingId },
        data: {
          startTime: params.startTime,
          endTime: params.endTime,
          history: {
            create: {
              fromStatus: params.currentStatus,
              toStatus: params.currentStatus,
              changedBy: "HOST",
              note: params.note,
            },
          },
        },
        include: bookingWithDetailsInclude,
      });
    });
  },
};
