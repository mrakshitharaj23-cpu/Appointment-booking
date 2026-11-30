import { z } from "zod";
import { sanitizedString, timeZoneSchema } from "@/shared/validation/common";

export const RESERVED_USERNAMES = new Set([
  "api",
  "auth",
  "book",
  "dashboard",
  "login",
  "logout",
  "register",
  "settings",
  "profile",
  "appointments",
  "availability",
  "bookings",
  "health",
  "admin",
]);

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username must be at least 3 characters")
  .max(40, "Username must be at most 40 characters")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Username may only contain lowercase letters, numbers, and single hyphens",
  )
  .refine((u) => !RESERVED_USERNAMES.has(u), {
    message: "This username is reserved",
  });

export const registerSchema = z.object({
  fullName: sanitizedString(2, 100),
  email: z.string().trim().toLowerCase().email("Invalid email address"),
  username: usernameSchema,
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be at most 128 characters"),
  timeZone: timeZoneSchema.optional().default("UTC"),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
