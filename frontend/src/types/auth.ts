import { z } from "zod";

export const userSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.email(),
  avatarUrl: z.string().nullable(),
  theme: z.enum(["SYSTEM", "LIGHT", "DARK"]),
});

export type User = z.infer<typeof userSchema>;
export const authResponseSchema = z.object({ user: userSchema });
export const messageResponseSchema = z.object({ message: z.string() });
