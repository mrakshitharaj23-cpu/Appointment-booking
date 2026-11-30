import { BookingStatus } from "@prisma/client";
import { z } from "zod";
import {
  optionalSanitizedString,
  sanitizedString,
  timeZoneSchema,
} from "@/shared/validation/common";

export const createPublicBookingSchema = z.object({
  username: z.string().trim().toLowerCase().min(1),
  appointmentTypeId: z.string().trim().min(1),
  startTime: z.string().datetime({ message: "Valid ISO UTC startTime is required" }),
  guestName: sanitizedString(2, 100),
  guestEmail: z.string().trim().toLowerCase().email("Valid email address is required"),
  guestNotes: optionalSanitizedString(1000),
  guestTimeZone: timeZoneSchema.optional().default("UTC"),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export const listBookingsQuerySchema = z.object({
  status: z.nativeEnum(BookingStatus).optional(),
});

export const cancelBookingSchema = z.object({
  reason: optionalSanitizedString(500),
});

export const rescheduleBookingSchema = z.object({
  startTime: z.string().datetime({ message: "Valid ISO UTC startTime is required" }),
  note: optionalSanitizedString(500),
});

export type CreatePublicBookingInput = z.input<typeof createPublicBookingSchema>;
export type CancelBookingInput = z.input<typeof cancelBookingSchema>;
export type RescheduleBookingInput = z.input<typeof rescheduleBookingSchema>;
