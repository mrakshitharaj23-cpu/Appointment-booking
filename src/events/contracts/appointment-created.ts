import { z } from "zod";

export const APPOINTMENT_CREATED_TOPIC = "appointment-created" as const;
export const APPOINTMENT_CREATED_EVENT_TYPE = "appointment.created" as const;
export const APPOINTMENT_CREATED_VERSION = 1 as const;

export const appointmentCreatedEventSchema = z.object({
  eventId: z.string().min(1),
  eventType: z.literal(APPOINTMENT_CREATED_EVENT_TYPE),
  eventVersion: z.literal(APPOINTMENT_CREATED_VERSION),
  occurredAt: z.string().datetime(),
  data: z.object({
    bookingId: z.string().min(1),
    hostId: z.string().min(1),
    guestEmail: z.string().email(),
    appointmentTypeId: z.string().min(1),
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),
  }),
});

export type AppointmentCreatedEvent = z.infer<typeof appointmentCreatedEventSchema>;

export function buildAppointmentCreatedEvent(
  eventId: string,
  data: AppointmentCreatedEvent["data"],
  occurredAt = new Date().toISOString(),
): AppointmentCreatedEvent {
  return appointmentCreatedEventSchema.parse({
    eventId,
    eventType: APPOINTMENT_CREATED_EVENT_TYPE,
    eventVersion: APPOINTMENT_CREATED_VERSION,
    occurredAt,
    data,
  });
}
