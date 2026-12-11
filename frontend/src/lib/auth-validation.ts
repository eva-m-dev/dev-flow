import { z } from "zod";

export type AuthenticationMode = "login" | "register";
const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address").max(254));
export const passwordSchema = z.string().min(12, "Use at least 12 characters")
  .refine((value) => new TextEncoder().encode(value).length <= 72, "Use no more than 72 UTF-8 bytes");

export function authenticationSchema(mode: AuthenticationMode) {
  return z.object({
    name: mode === "register" ? z.string().trim().min(2, "Enter at least 2 characters").max(100) : z.string(),
    email,
    password: mode === "register" ? passwordSchema : z.string().min(1, "Enter your password")
      .refine((value) => new TextEncoder().encode(value).length <= 72, "Use no more than 72 UTF-8 bytes"),
    confirmPassword: z.string(),
  }).refine((value) => mode !== "register" || value.password === value.confirmPassword, {
    path: ["confirmPassword"], message: "Passwords do not match",
  });
}

export type AuthenticationValues = z.infer<ReturnType<typeof authenticationSchema>>;
export const recoverySchema = z.object({ email });
export const newPasswordSchema = z.object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"], message: "Passwords do not match",
  });
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password")
    .refine((value) => new TextEncoder().encode(value).length <= 72, "Use no more than 72 UTF-8 bytes"),
  newPassword: passwordSchema,
  confirmNewPassword: z.string(),
}).refine((value) => value.newPassword === value.confirmNewPassword, {
  path: ["confirmNewPassword"], message: "Passwords do not match",
});

const destinations = new Set(["/dashboard", "/projects", "/tasks", "/team", "/notifications", "/settings"]);

export function safeDestination(value: string | undefined | null) {
  return value && (destinations.has(value) || /^\/(projects|tasks)\/[a-zA-Z0-9_-]{1,128}$/.test(value) || /^\/projects\/[a-zA-Z0-9_-]{1,128}\/members\/[a-zA-Z0-9_-]{1,128}$/.test(value) || /^\/invitations\/accept\?token=[a-f0-9]{64}$/.test(value)) ? value : "/dashboard";
}
