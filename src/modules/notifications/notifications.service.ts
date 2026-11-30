import { NotificationStatus } from "@prisma/client";
import { DateTime } from "luxon";
import type { SchedulaDomainEvent } from "@/events/contracts";
import { deliverEmailNotification } from "@/modules/notifications/mailer";
import { notificationsRepository } from "@/modules/notifications/notifications.repository";
import { logger } from "@/shared/utils/logger";

export interface ProcessedNotificationResult {
  status: "PROCESSED" | "SKIPPED_DUPLICATE";
  deliveryMode?: "SMTP" | "DEV_LOGGER";
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export const notificationsService = {
  async processDomainEvent(
    event: SchedulaDomainEvent,
  ): Promise<ProcessedNotificationResult> {
    // Idempotency guard: if this eventId already succeeded, do not resend
    const existing = await notificationsRepository.findByEventId(event.eventId);
    if (
      existing &&
      (existing.status === NotificationStatus.SENT ||
        existing.status === NotificationStatus.LOGGED_DEV)
    ) {
      logger.info("Skipping duplicate notification event", {
        service: "notifications-service",
        eventId: event.eventId,
        eventType: event.eventType,
      });
      return { status: "SKIPPED_DUPLICATE" };
    }

    const booking = await notificationsRepository.findBookingContext(event.data.bookingId);
    if (!booking) {
      throw new Error(`Booking ${event.data.bookingId} not found for event ${event.eventId}`);
    }

    const hostName = booking.host.profile?.fullName ?? "Schedula Host";
    const hostTimeZone = booking.host.profile?.timeZone ?? "UTC";
    const guestTimeZone = booking.guestTimeZone || hostTimeZone;

    const guestFormattedStart = DateTime.fromISO(event.data.startTime, { zone: "utc" })
      .setZone(guestTimeZone)
      .toFormat("EEEE, LLL d, yyyy 'at' hh:mm a ZZZZ");

    const isCreated = event.eventType === "appointment.created";
    const subject = isCreated
      ? `Confirmed: ${booking.appointmentType.title} with ${hostName}`
      : `Cancelled: ${booking.appointmentType.title} with ${hostName}`;

    const text = isCreated
      ? [
          `Hi ${booking.guestName},`,
          "",
          `Your ${booking.appointmentType.title} (${booking.appointmentType.durationMinutes} min) with ${hostName} is confirmed.`,
          `When: ${guestFormattedStart}`,
          `Location: ${booking.appointmentType.location}`,
          `Booking ID: ${booking.id}`,
          "",
          "Thank you for using Schedula.",
        ].join("\n")
      : [
          `Hi ${booking.guestName},`,
          "",
          `Your ${booking.appointmentType.title} with ${hostName} scheduled for ${guestFormattedStart} has been cancelled.`,
          event.eventType === "appointment.cancelled" && event.data.reason
            ? `Reason: ${event.data.reason}`
            : "",
          `Booking ID: ${booking.id}`,
        ]
          .filter(Boolean)
          .join("\n");

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #0f172a; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <p style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #2563eb; margin: 0 0 8px;">Schedula</p>
        <h2 style="margin: 0 0 16px; font-size: 20px;">${escapeHtml(subject)}</h2>
        <p style="margin: 0 0 12px; color: #334155;">Hi ${escapeHtml(booking.guestName)},</p>
        <p style="margin: 0 0 16px; color: #334155;">
          ${
            isCreated
              ? `Your appointment with <strong>${escapeHtml(hostName)}</strong> is confirmed.`
              : `Your appointment with <strong>${escapeHtml(hostName)}</strong> has been cancelled.`
          }
        </p>
        <div style="background: #f8fafc; border-radius: 8px; padding: 14px 16px; margin-bottom: 16px; font-size: 14px; color: #1e293b;">
          <div><strong>Session:</strong> ${escapeHtml(booking.appointmentType.title)} (${booking.appointmentType.durationMinutes} min)</div>
          <div><strong>When:</strong> ${escapeHtml(guestFormattedStart)}</div>
          <div><strong>Location:</strong> ${escapeHtml(booking.appointmentType.location)}</div>
          <div><strong>Reference:</strong> ${escapeHtml(booking.id)}</div>
        </div>
      </div>
    `;

    await notificationsRepository.upsertLogAttempt({
      eventId: event.eventId,
      bookingId: booking.id,
      hostId: booking.hostId,
      eventType: event.eventType,
      recipientEmail: event.data.guestEmail,
      subject,
      bodyPreview: text.slice(0, 400),
    });

    try {
      const delivery = await deliverEmailNotification({
        to: event.data.guestEmail,
        subject,
        text,
        html,
      });

      await notificationsRepository.markSent(
        event.eventId,
        delivery.mode === "SMTP" ? "SENT" : "LOGGED_DEV",
      );

      logger.info("Notification processed", {
        service: "notifications-service",
        eventId: event.eventId,
        bookingId: booking.id,
        deliveryMode: delivery.mode,
      });

      return { status: "PROCESSED", deliveryMode: delivery.mode };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await notificationsRepository.markFailed(event.eventId, message);
      throw err;
    }
  },

  async listHostNotifications(hostId: string) {
    const rows = await notificationsRepository.listRecentForHost(hostId);
    return rows.map((n) => ({
      id: n.id,
      eventId: n.eventId,
      bookingId: n.bookingId,
      eventType: n.eventType,
      recipientEmail: n.recipientEmail,
      subject: n.subject,
      status: n.status,
      attempts: n.attempts,
      lastError: n.lastError,
      sentAt: n.sentAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
    }));
  },
};
