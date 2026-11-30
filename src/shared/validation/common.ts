import { IANAZone } from "luxon";
import { z } from "zod";

export function sanitizeText(input: string): string {
  return input
    .replace(/[<>]/g, "")
    .replace(/\u0000/g, "")
    .trim();
}

export const sanitizedString = (min = 1, max = 500) =>
  z
    .string()
    .transform(sanitizeText)
    .pipe(z.string().min(min).max(max));

export const optionalSanitizedString = (max = 1000) =>
  z
    .string()
    .optional()
    .nullable()
    .transform((v) => {
      if (v === undefined || v === null) return null;
      const cleaned = sanitizeText(v);
      return cleaned.length === 0 ? null : cleaned;
    })
    .refine((v) => v === null || v.length <= max, {
      message: `Must be at most ${max} characters`,
    });

export const timeZoneSchema = z
  .string()
  .trim()
  .refine((tz) => IANAZone.isValidZone(tz), {
    message: "Invalid IANA time zone (e.g., America/New_York, Asia/Kolkata, UTC)",
  });

export const hhmmSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be in HH:mm 24-hour format");

export const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "appointment";
}
