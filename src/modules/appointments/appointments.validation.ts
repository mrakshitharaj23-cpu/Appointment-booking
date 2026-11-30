import { z } from "zod";
import { optionalSanitizedString, sanitizedString } from "@/shared/validation/common";

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Color must be a 6-digit hex code (e.g., #2563EB)");

export const createAppointmentTypeSchema = z.object({
  title: sanitizedString(2, 120),
  description: optionalSanitizedString(1000),
  durationMinutes: z.coerce
    .number()
    .int()
    .min(5, "Duration must be at least 5 minutes")
    .max(480, "Duration cannot exceed 480 minutes"),
  location: sanitizedString(2, 300),
  color: hexColorSchema.optional().default("#2563EB"),
  isActive: z.boolean().optional().default(true),
});

export const updateAppointmentTypeSchema = createAppointmentTypeSchema.partial().refine(
  (obj) => Object.keys(obj).length > 0,
  "At least one field must be provided for update",
);

export type CreateAppointmentTypeInput = z.infer<typeof createAppointmentTypeSchema>;
export type UpdateAppointmentTypeInput = z.infer<typeof updateAppointmentTypeSchema>;
