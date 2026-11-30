import { z } from "zod";
import { usernameSchema } from "@/modules/auth/auth.validation";
import {
  optionalSanitizedString,
  sanitizedString,
  timeZoneSchema,
} from "@/shared/validation/common";

export const updateProfileSchema = z.object({
  fullName: sanitizedString(2, 100),
  email: z.string().trim().toLowerCase().email("Invalid email address"),
  username: usernameSchema,
  profileImage: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (!v || v.length === 0 ? null : v))
    .refine(
      (v) => v === null || v.startsWith("https://") || v.startsWith("http://") || v.startsWith("/"),
      "Profile image must be a valid URL or path",
    ),
  bio: optionalSanitizedString(500),
  timeZone: timeZoneSchema,
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
