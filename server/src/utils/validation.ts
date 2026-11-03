import { z } from "zod";

const usernameRule = z
  .string()
  .min(3, "Username must be at least 3 characters")
  .max(30, "Username must be at most 30 characters")
  .regex(/^[a-zA-Z0-9_]+$/, "Only letters, numbers, and underscores allowed");

export const registerSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  username: usernameRule,
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
  name: z.string().min(2, "Name must be at least 2 characters").max(80),
  // This allows the phone to be empty (""), undefined, or a valid 6-20 digit string
  phone: z.preprocess(
    (val) => (val === "" || val === null ? undefined : val),
    z.string().min(6, "Phone must be at least 6 digits").max(20).optional()
  ),
  role: z.enum(["PATIENT", "STAFF", "ADMIN"]).default("PATIENT"),
  profilePicUrl: z.string().url().optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  email: z.string().email(),
  code: z.string().min(4).max(8),
  newPassword: z.string().min(8),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

export const checkUsernameSchema = z.object({
  u: usernameRule,
});

export const otpRequestSchema = z.object({
  channel: z.enum(["EMAIL", "PHONE"]),
});

export const otpConfirmSchema = z.object({
  channel: z.enum(["EMAIL", "PHONE"]),
  code: z.string().regex(/^\d{6}$/, "Code must be 6 digits"),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
