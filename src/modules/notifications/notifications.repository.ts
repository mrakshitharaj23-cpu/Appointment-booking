import { NotificationStatus } from "@prisma/client";
import { getPrisma } from "@/infrastructure/postgres/prisma";

export const notificationsRepository = {
  async findByEventId(eventId: string) {
    const prisma = getPrisma();
    return prisma.notificationLog.findUnique({
      where: { eventId },
    });
  },

  async findBookingContext(bookingId: string) {
    const prisma = getPrisma();
    return prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        appointmentType: true,
        host: {
          include: { profile: true },
        },
      },
    });
  },

  async listRecentForHost(hostId: string, limit = 15) {
    const prisma = getPrisma();
    return prisma.notificationLog.findMany({
      where: { hostId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
  },

  async upsertLogAttempt(data: {
    eventId: string;
    bookingId: string;
    hostId: string;
    eventType: string;
    recipientEmail: string;
    subject: string;
    bodyPreview: string;
  }) {
    const prisma = getPrisma();
    return prisma.notificationLog.upsert({
      where: { eventId: data.eventId },
      update: {
        attempts: { increment: 1 },
      },
      create: {
        eventId: data.eventId,
        bookingId: data.bookingId,
        hostId: data.hostId,
        eventType: data.eventType,
        recipientEmail: data.recipientEmail,
        subject: data.subject,
        bodyPreview: data.bodyPreview,
        status: NotificationStatus.PENDING,
        attempts: 1,
      },
    });
  },

  async markSent(
    eventId: string,
    status: "SENT" | "LOGGED_DEV",
  ) {
    const prisma = getPrisma();
    return prisma.notificationLog.update({
      where: { eventId },
      data: {
        status:
          status === "SENT" ? NotificationStatus.SENT : NotificationStatus.LOGGED_DEV,
        sentAt: new Date(),
        lastError: null,
      },
    });
  },

  async markFailed(eventId: string, errorMessage: string) {
    const prisma = getPrisma();
    return prisma.notificationLog.update({
      where: { eventId },
      data: {
        status: NotificationStatus.FAILED,
        lastError: errorMessage.slice(0, 1000),
      },
    });
  },
};
