import { z } from "zod";

const usernameRule = z
  .string()
  .min(3, "Username must be at least 3 characters")
  .max(30, "Username must be at most 30 characters")
  .regex(/^[a-zA-Z0-9_]+$/, "Only letters, numbers, and underscores allowed");

export const registerSchema = z.object({
  email: z.string().email(),
  username: usernameRule,
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
  name: z.string().min(2).max(80),
  phone: z.string().min(6).max(20).optional(),
  role: z.enum(["PATIENT", "STAFF", "ADMIN"]).optional(),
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
