import { z } from "zod";

const avatarUrl = z.url({ protocol: /^https$/ }).max(2048).refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password;
}, "Avatar URLs must not contain credentials");

export const profileSchema = z.strictObject({
  name: z.string().trim().min(2).max(100),
  avatarUrl: avatarUrl.nullable(),
});
export type ProfileInput = z.infer<typeof profileSchema>;
export const notificationPreferencesSchema = z.strictObject({
  taskAssignmentNotifications: z.boolean(),
});
