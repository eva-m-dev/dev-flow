import { z } from "zod";

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const passwordSchema = z.string().min(12, "Use at least 12 characters")
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password must not exceed 72 UTF-8 bytes");

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email,
  password: passwordSchema,
}).strict();

export const loginSchema = z.object({
  email,
  password: z.string().min(1).refine((value) => Buffer.byteLength(value, "utf8") <= 72),
}).strict();

export const forgotPasswordSchema = z.object({ email }).strict();
export const resetPasswordSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  password: passwordSchema,
}).strict();
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).refine((value) => Buffer.byteLength(value, "utf8") <= 72),
  newPassword: passwordSchema,
}).strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
