import type { Prisma, PrismaClient, ProjectRole } from "@prisma/client";
import { requireProjectAccess, requireTaskAccess } from "./permissions.service.ts";
import type { InvitationMailService } from "./mail.service.ts";
import { ApiError } from "../utils/api-error.ts";
import { hashToken, randomToken } from "../utils/tokens.ts";
import { memberUserSelect } from "../types/resources.ts";
import { paginationMeta } from "../utils/pagination.ts";

const invitationLifetime = 7 * 24 * 60 * 60 * 1000;

async function lockProject(transaction: Prisma.TransactionClient, projectId: string) {
  await transaction.$queryRaw`SELECT id FROM "Project" WHERE id = ${projectId} FOR NO KEY UPDATE`;
}

export function createCollaborationService(database: PrismaClient, mail: InvitationMailService) {
  return {
    async invite(userId: string, projectId: string, email: string, role: "ADMIN" | "MEMBER") {
      const token = randomToken();
      const tokenHash = hashToken(token);
      const result = await database.$transaction(async (tx) => {
        await lockProject(tx, projectId);
        const actor = await requireProjectAccess(tx, userId, projectId, ["OWNER", "ADMIN"]);
        if (actor.role === "ADMIN" && role !== "MEMBER") throw new ApiError(403, "FORBIDDEN", "Only owners can invite admins.");
        const project = await tx.project.findUniqueOrThrow({ where: { id: projectId }, select: { name: true } });
        const recipient = await tx.user.findUnique({ where: { email }, select: { id: true } });
        if (recipient && await tx.projectMember.findUnique({ where: { projectId_userId: { projectId, userId: recipient.id } } })) {
          throw new ApiError(409, "ALREADY_MEMBER", "This user is already a project member.");
        }
        await tx.invitation.upsert({
          where: { projectId_email: { projectId, email } },
          create: { projectId, email, invitedById: userId, role, tokenHash, expiresAt: new Date(Date.now() + invitationLifetime) },
          update: { invitedById: userId, role, tokenHash, status: "PENDING", acceptedAt: null, expiresAt: new Date(Date.now() + invitationLifetime) },
        });
        return project;
      });
      try {
        await mail.sendInvitation(email, token, result.name);
      } catch (error) {
        await database.invitation.updateMany({ where: { projectId, email, tokenHash, status: "PENDING" }, data: { status: "REVOKED" } });
        throw error;
      }
      await database.$transaction(async (tx) => {
        const invitation = await tx.invitation.findFirst({ where: { projectId, email, tokenHash, status: "PENDING" } });
        if (!invitation) throw new ApiError(409, "INVITATION_SUPERSEDED", "This invitation was superseded. Please send it again.");
        const recipient = await tx.user.findUnique({ where: { email }, select: { id: true } });
        if (recipient) await tx.notification.create({ data: {
          userId: recipient.id, projectId, type: "PROJECT_INVITATION", title: "Project invitation",
          message: `You have been invited to ${result.name}. Open the link in your invitation email to accept.`,
        } });
        await tx.activityLog.create({ data: { projectId, actorId: userId, action: "MEMBER_INVITED", metadata: { role } } });
      });
      return { message: "Invitation sent." };
    },
    async accept(userId: string, token: string) {
      return database.$transaction(async (tx) => {
        const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
        const invitation = await tx.invitation.findUnique({ where: { tokenHash: hashToken(token) } });
        if (!invitation || invitation.status !== "PENDING" || invitation.expiresAt <= new Date() || invitation.email !== user.email) {
          throw new ApiError(400, "INVALID_INVITATION", "This invitation is invalid, expired, or belongs to another email address.");
        }
        await lockProject(tx, invitation.projectId);
        const claimed = await tx.invitation.updateMany({
          where: { id: invitation.id, status: "PENDING", tokenHash: invitation.tokenHash, expiresAt: { gt: new Date() } },
          data: { status: "ACCEPTED", acceptedAt: new Date() },
        });
        if (claimed.count !== 1) throw new ApiError(400, "INVALID_INVITATION", "This invitation is no longer available.");
        await tx.projectMember.upsert({
          where: { projectId_userId: { projectId: invitation.projectId, userId } },
          create: { projectId: invitation.projectId, userId, role: invitation.role }, update: {},
        });
        await tx.activityLog.create({ data: { projectId: invitation.projectId, actorId: userId, action: "MEMBER_JOINED" } });
        await tx.notification.updateMany({ where: { userId, projectId: invitation.projectId, type: "PROJECT_INVITATION", readAt: null }, data: { readAt: new Date() } });
        return { projectId: invitation.projectId };
      });
    },
    async changeRole(userId: string, projectId: string, memberId: string, role: "ADMIN" | "MEMBER") {
      return database.$transaction(async (tx) => {
        await lockProject(tx, projectId);
        await requireProjectAccess(tx, userId, projectId, ["OWNER"]);
        const member = await tx.projectMember.findFirst({ where: { id: memberId, projectId } });
        if (!member) throw new ApiError(404, "MEMBER_NOT_FOUND", "Member not found.");
        if (member.role === "OWNER") throw new ApiError(403, "FORBIDDEN", "Owners cannot be demoted.");
        const updated = await tx.projectMember.update({ where: { id: memberId }, data: { role }, include: { user: { select: memberUserSelect } } });
        if (member.role !== role) await tx.activityLog.create({ data: { projectId, actorId: userId, action: "MEMBER_ROLE_CHANGED", metadata: { memberName: updated.user.name, role } } });
        return updated;
      });
    },
    async memberProfile(userId: string, projectId: string, memberId: string) {
      const member = await database.projectMember.findFirst({
        where: { id: memberId, projectId, project: { members: { some: { userId } } } },
        select: { id: true, userId: true, role: true, createdAt: true, user: { select: memberUserSelect } },
      });
      if (!member) throw new ApiError(404, "MEMBER_NOT_FOUND", "Member not found.");
      return member;
    },
    async removeMember(userId: string, projectId: string, memberId: string) {
      return database.$transaction(async (tx) => {
        await lockProject(tx, projectId);
        const actor = await requireProjectAccess(tx, userId, projectId, ["OWNER", "ADMIN"]);
        await tx.$queryRaw`SELECT id FROM "ProjectMember" WHERE id = ${memberId} AND "projectId" = ${projectId} FOR UPDATE`;
        const member = await tx.projectMember.findFirst({ where: { id: memberId, projectId }, include: { user: { select: memberUserSelect } } });
        if (!member) throw new ApiError(404, "MEMBER_NOT_FOUND", "Member not found.");
        if (member.role === "OWNER" || (actor.role === "ADMIN" && member.role !== "MEMBER")) {
          throw new ApiError(403, "FORBIDDEN", "Your project role cannot remove this member.");
        }
        await tx.task.updateMany({ where: { projectId, assigneeId: member.userId }, data: { assigneeId: null } });
        await tx.notification.deleteMany({ where: { projectId, userId: member.userId } });
        await tx.projectMember.delete({ where: { id: member.id } });
        await tx.activityLog.create({ data: { projectId, actorId: userId, action: "MEMBER_REMOVED", metadata: { memberName: member.user.name } } });
        return { message: "Member removed." };
      });
    },
    async comments(userId: string, taskId: string) {
      await requireTaskAccess(database, userId, taskId);
      return database.taskComment.findMany({ where: { taskId, task: { project: { members: { some: { userId } } } } }, include: { author: { select: memberUserSelect } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    },
    async addComment(userId: string, taskId: string, content: string) {
      return database.$transaction(async (tx) => {
        const task = await requireTaskAccess(tx, userId, taskId);
        const comment = await tx.taskComment.create({ data: { taskId, authorId: userId, content }, include: { author: { select: memberUserSelect } } });
        await tx.activityLog.create({ data: { projectId: task.projectId, actorId: userId, action: "TASK_COMMENTED", metadata: { taskId, taskTitle: task.title } } });
        return comment;
      });
    },
    async activity(userId: string, projectId: string, page: number, pageSize: number) {
      return database.$transaction(async (tx) => {
        await requireProjectAccess(tx, userId, projectId);
        const where = { projectId, project: { members: { some: { userId } } } };
        const [items, total] = await Promise.all([
          tx.activityLog.findMany({ where, include: { actor: { select: memberUserSelect } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize }),
          tx.activityLog.count({ where }),
        ]);
        return { items, meta: paginationMeta(page, pageSize, total) };
      }, { isolationLevel: "RepeatableRead" });
    },
    async notifications(userId: string, page: number, pageSize: number, unreadOnly: boolean) {
      return database.$transaction(async (tx) => {
        const where = { userId, ...(unreadOnly ? { readAt: null } : {}) };
        const [items, unreadCount, total] = await Promise.all([
          tx.notification.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize }),
          tx.notification.count({ where: { userId, readAt: null } }),
          tx.notification.count({ where }),
        ]);
        return { items, unreadCount, meta: paginationMeta(page, pageSize, total) };
      }, { isolationLevel: "RepeatableRead" });
    },
    async markRead(userId: string, id: string) {
      const result = await database.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
      if (!result.count && !await database.notification.findFirst({ where: { id, userId }, select: { id: true } })) {
        throw new ApiError(404, "NOTIFICATION_NOT_FOUND", "Notification not found.");
      }
      return { message: "Notification marked as read." };
    },
  };
}

export type AssignableProjectRole = Extract<ProjectRole, "ADMIN" | "MEMBER">;
