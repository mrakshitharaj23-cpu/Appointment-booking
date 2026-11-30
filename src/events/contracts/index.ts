import {
  APPOINTMENT_CREATED_TOPIC,
  appointmentCreatedEventSchema,
  type AppointmentCreatedEvent,
} from "./appointment-created";
import {
  APPOINTMENT_CANCELLED_TOPIC,
  appointmentCancelledEventSchema,
  type AppointmentCancelledEvent,
} from "./appointment-cancelled";

export * from "./appointment-created";
export * from "./appointment-cancelled";

export type SchedulaDomainEvent = AppointmentCreatedEvent | AppointmentCancelledEvent;

export const KAFKA_TOPICS = {
  APPOINTMENT_CREATED: APPOINTMENT_CREATED_TOPIC,
  APPOINTMENT_CANCELLED: APPOINTMENT_CANCELLED_TOPIC,
} as const;

export const NOTIFICATION_CONSUMER_GROUP = "notification-service" as const;

export function parseKafkaEvent(topic: string, rawPayload: string): SchedulaDomainEvent {
  const json: unknown = JSON.parse(rawPayload);
  if (topic === APPOINTMENT_CREATED_TOPIC) {
    return appointmentCreatedEventSchema.parse(json);
  }
  if (topic === APPOINTMENT_CANCELLED_TOPIC) {
    return appointmentCancelledEventSchema.parse(json);
  }
  throw new Error(`Unsupported Kafka topic: ${topic}`);
}
