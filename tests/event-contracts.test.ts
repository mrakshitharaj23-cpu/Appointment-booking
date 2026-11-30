import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  APPOINTMENT_CANCELLED_TOPIC,
  APPOINTMENT_CREATED_TOPIC,
  buildAppointmentCancelledEvent,
  buildAppointmentCreatedEvent,
  parseKafkaEvent,
} from "../src/events/contracts";

describe("Kafka Event Contracts", () => {
  it("builds and parses versioned appointment.created events", () => {
    const event = buildAppointmentCreatedEvent("evt-123", {
      bookingId: "bkg-1",
      hostId: "host-1",
      guestEmail: "student@university.edu",
      appointmentTypeId: "type-1",
      startTime: "2026-12-07T04:30:00.000Z",
      endTime: "2026-12-07T05:00:00.000Z",
    });

    assert.equal(event.eventType, "appointment.created");
    assert.equal(event.eventVersion, 1);

    const parsed = parseKafkaEvent(APPOINTMENT_CREATED_TOPIC, JSON.stringify(event));
    assert.equal(parsed.eventId, "evt-123");
    assert.equal(parsed.data.bookingId, "bkg-1");
  });

  it("builds and parses versioned appointment.cancelled events", () => {
    const event = buildAppointmentCancelledEvent("evt-456", {
      bookingId: "bkg-1",
      hostId: "host-1",
      guestEmail: "student@university.edu",
      appointmentTypeId: "type-1",
      startTime: "2026-12-07T04:30:00.000Z",
      endTime: "2026-12-07T05:00:00.000Z",
      cancelledBy: "HOST",
      reason: "Schedule conflict",
    });

    const parsed = parseKafkaEvent(APPOINTMENT_CANCELLED_TOPIC, JSON.stringify(event));
    assert.equal(parsed.eventType, "appointment.cancelled");
    assert.equal(parsed.data.bookingId, "bkg-1");
  });

  it("rejects malformed event payloads", () => {
    assert.throws(() =>
      parseKafkaEvent(
        APPOINTMENT_CREATED_TOPIC,
        JSON.stringify({ eventId: "x", eventType: "appointment.created" }),
      ),
    );
  });
});
