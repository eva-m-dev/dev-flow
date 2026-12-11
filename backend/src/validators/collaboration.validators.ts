import { z } from "zod";

const role = z.enum(["ADMIN", "MEMBER"]);
export const inviteSchema = z.strictObject({ email: z.string().trim().toLowerCase().pipe(z.email().max(254)), role });
export const acceptInvitationSchema = z.strictObject({ token: z.string().regex(/^[a-f0-9]{64}$/) });
export const memberRoleSchema = z.strictObject({ role });
export const commentSchema = z.strictObject({ content: z.string().trim().min(1).max(10000) });
export const collaborationPageQuery = z.strictObject({ page: z.coerce.number().int().min(1).max(100000).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) });
export const notificationsQuery = collaborationPageQuery.extend({ unreadOnly: z.enum(["true", "false"]).default("false") });
