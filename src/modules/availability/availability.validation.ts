import { z } from "zod";
import {
  hhmmSchema,
  isoDateSchema,
  optionalSanitizedString,
  sanitizedString,
  timeZoneSchema,
  toMinutes,
} from "@/shared/validation/common";

export const availabilityRuleInputSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    isEnabled: z.boolean(),
    startTime: hhmmSchema,
    endTime: hhmmSchema,
  })
  .refine(
    (r) => !r.isEnabled || toMinutes(r.endTime) > toMinutes(r.startTime),
    "End time must be after start time for enabled weekdays",
  );

export const availabilityBreakInputSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6).nullable().optional().default(null),
    label: sanitizedString(1, 60).optional().default("Break"),
    startTime: hhmmSchema,
    endTime: hhmmSchema,
  })
  .refine(
    (b) => toMinutes(b.endTime) > toMinutes(b.startTime),
    "Break end time must be after break start time",
  );

export const updateAvailabilitySchema = z.object({
  timeZone: timeZoneSchema,
  defaultSlotMinutes: z.coerce.number().int().min(5).max(480),
  bufferMinutes: z.coerce.number().int().min(0).max(120),
  minAdvanceMinutes: z.coerce.number().int().min(0).max(43200),
  maxAdvanceDays: z.coerce.number().int().min(1).max(365),
  rules: z.array(availabilityRuleInputSchema).length(7, "Must provide rules for all 7 days"),
  breaks: z.array(availabilityBreakInputSchema).max(20).optional().default([]),
});

export const createUnavailableDateSchema = z.object({
  date: isoDateSchema,
  reason: optionalSanitizedString(200),
});

export const publicSlotsQuerySchema = z.object({
  username: z.string().trim().min(1),
  appointmentTypeId: z.string().trim().min(1),
  date: isoDateSchema,
});

export type UpdateAvailabilityInput = z.infer<typeof updateAvailabilitySchema>;
export type CreateUnavailableDateInput = z.infer<typeof createUnavailableDateSchema>;
