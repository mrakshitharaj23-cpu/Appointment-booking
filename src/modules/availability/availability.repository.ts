import { BookingStatus } from "@prisma/client";
import { getPrisma } from "@/infrastructure/postgres/prisma";

export const availabilityRepository = {
  async getHostAvailabilityBundle(hostId: string) {
    const prisma = getPrisma();
    const [profile, rules, breaks, unavailableDates] = await Promise.all([
      prisma.userProfile.findUnique({ where: { userId: hostId } }),
      prisma.availabilityRule.findMany({
        where: { hostId },
        orderBy: { dayOfWeek: "asc" },
      }),
      prisma.availabilityBreak.findMany({
        where: { hostId },
        orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      }),
      prisma.unavailableDate.findMany({
        where: { hostId },
        orderBy: { date: "asc" },
      }),
    ]);

    return { profile, rules, breaks, unavailableDates };
  },

  async saveAvailabilityConfig(
    hostId: string,
    data: {
      timeZone: string;
      defaultSlotMinutes: number;
      bufferMinutes: number;
      minAdvanceMinutes: number;
      maxAdvanceDays: number;
      rules: Array<{
        dayOfWeek: number;
        isEnabled: boolean;
        startTime: string;
        endTime: string;
      }>;
      breaks: Array<{
        dayOfWeek: number | null;
        label: string;
        startTime: string;
        endTime: string;
      }>;
    },
  ) {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      await tx.userProfile.update({
        where: { userId: hostId },
        data: {
          timeZone: data.timeZone,
          defaultSlotMinutes: data.defaultSlotMinutes,
          bufferMinutes: data.bufferMinutes,
          minAdvanceMinutes: data.minAdvanceMinutes,
          maxAdvanceDays: data.maxAdvanceDays,
        },
      });

      for (const rule of data.rules) {
        await tx.availabilityRule.upsert({
          where: {
            hostId_dayOfWeek: {
              hostId,
              dayOfWeek: rule.dayOfWeek,
            },
          },
          update: {
            isEnabled: rule.isEnabled,
            startTime: rule.startTime,
            endTime: rule.endTime,
          },
          create: {
            hostId,
            dayOfWeek: rule.dayOfWeek,
            isEnabled: rule.isEnabled,
            startTime: rule.startTime,
            endTime: rule.endTime,
          },
        });
      }

      await tx.availabilityBreak.deleteMany({ where: { hostId } });
      if (data.breaks.length > 0) {
        await tx.availabilityBreak.createMany({
          data: data.breaks.map((b) => ({
            hostId,
            dayOfWeek: b.dayOfWeek,
            label: b.label,
            startTime: b.startTime,
            endTime: b.endTime,
          })),
        });
      }
    });
  },

  async findUnavailableDate(hostId: string, date: string) {
    const prisma = getPrisma();
    return prisma.unavailableDate.findUnique({
      where: { hostId_date: { hostId, date } },
    });
  },

  async findUnavailableDateById(id: string) {
    const prisma = getPrisma();
    return prisma.unavailableDate.findUnique({ where: { id } });
  },

  async upsertUnavailableDate(hostId: string, date: string, reason: string | null) {
    const prisma = getPrisma();
    return prisma.unavailableDate.upsert({
      where: { hostId_date: { hostId, date } },
      update: { reason },
      create: { hostId, date, reason },
    });
  },

  async deleteUnavailableDate(id: string) {
    const prisma = getPrisma();
    return prisma.unavailableDate.delete({ where: { id } });
  },

  async findActiveBookingsInWindow(hostId: string, windowStart: Date, windowEnd: Date) {
    const prisma = getPrisma();
    return prisma.booking.findMany({
      where: {
        hostId,
        status: { in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
        startTime: { lt: windowEnd },
        endTime: { gt: windowStart },
      },
      select: {
        id: true,
        startTime: true,
        endTime: true,
      },
      orderBy: { startTime: "asc" },
    });
  },
};
