import { z } from "zod";

export const APPOINTMENT_CANCELLED_TOPIC = "appointment-cancelled" as const;
export const APPOINTMENT_CANCELLED_EVENT_TYPE = "appointment.cancelled" as const;
export const APPOINTMENT_CANCELLED_VERSION = 1 as const;

export const appointmentCancelledEventSchema = z.object({
  eventId: z.string().min(1),
  eventType: z.literal(APPOINTMENT_CANCELLED_EVENT_TYPE),
  eventVersion: z.literal(APPOINTMENT_CANCELLED_VERSION),
  occurredAt: z.string().datetime(),
  data: z.object({
    bookingId: z.string().min(1),
    hostId: z.string().min(1),
    guestEmail: z.string().email(),
    appointmentTypeId: z.string().min(1),
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),
    cancelledBy: z.enum(["HOST", "GUEST", "SYSTEM"]),
    reason: z.string().max(500).nullable().optional(),
  }),
});

export type AppointmentCancelledEvent = z.infer<typeof appointmentCancelledEventSchema>;

export function buildAppointmentCancelledEvent(
  eventId: string,
  data: AppointmentCancelledEvent["data"],
  occurredAt = new Date().toISOString(),
): AppointmentCancelledEvent {
  return appointmentCancelledEventSchema.parse({
    eventId,
    eventType: APPOINTMENT_CANCELLED_EVENT_TYPE,
    eventVersion: APPOINTMENT_CANCELLED_VERSION,
    occurredAt,
    data,
  });
}
