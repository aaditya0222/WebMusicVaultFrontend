import { z } from "zod";

// Mirrors backend/src/schemas/user.schema.ts so the client validates with
// the exact same rules the API enforces.
const username = z
  .string()
  .trim()
  .min(2, "Username must be at least 2 characters")
  .max(30, "Username must be less than or equal to 30 characters")
  .regex(
    /^[A-Za-z0-9._]+$/,
    "Username can only contain letters, numbers, dots, and underscores",
  );

const displayName = z
  .string()
  .trim()
  .min(2, "Display name must be at least 2 characters")
  .max(30, "Display name must be less than or equal to 30 characters");

const updateUserSchema = z.object({
  displayName,
  username,
});

type UpdateUserSchemaType = z.infer<typeof updateUserSchema>;

// Mirrors backend checkPasswordSchema — step 1 of every security change.
const checkPasswordSchema = z.object({
  currentPassword: z
    .string()
    .min(8, "Password must be at least 8 characters long")
    .max(50, "Password must be less than or equal to 50 characters"),
});

type CheckPasswordPayload = z.infer<typeof checkPasswordSchema>;

// Mirrors backend changePasswordSchema ({ newPassword, otp } — current
// password is verified separately through check-password).
const changePasswordSchema = z.object({
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters long")
    .max(50, "Password must be less than or equal to 50 characters"),
  otp: z.coerce
    .string()
    .trim()
    .length(6, "Otp must be combination of 6 numbers"),
});

type ChangePasswordPayload = z.infer<typeof changePasswordSchema>;

// Mirrors backend changeEmailSchema.
const changeEmailSchema = z.object({
  newEmail: z
    .string()
    .email("Invalid email format")
    .trim()
    .toLowerCase(),
  otp: z.coerce
    .string()
    .trim()
    .length(6, "Otp must be combination of 6 numbers"),
});

type ChangeEmailPayload = z.infer<typeof changeEmailSchema>;

export {
  updateUserSchema,
  checkPasswordSchema,
  changePasswordSchema,
  changeEmailSchema,
};

export type {
  UpdateUserSchemaType,
  CheckPasswordPayload,
  ChangePasswordPayload,
  ChangeEmailPayload,
};
