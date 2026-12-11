import type { Prisma, ProjectRole } from "@prisma/client";
import { ApiError } from "../utils/api-error.ts";

export const PROJECT_MANAGERS: ProjectRole[] = ["OWNER", "ADMIN"];

export async function requireProjectAccess(
  database: Prisma.TransactionClient, userId: string, projectId: string, roles?: ProjectRole[],
) {
  const membership = await database.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
    select: { role: true },
  });
  if (!membership) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
  if (roles && !roles.includes(membership.role)) {
    throw new ApiError(403, "FORBIDDEN", "Your project role does not allow this action.");
  }
  return membership;
}

export async function requireTaskAccess(
  database: Prisma.TransactionClient, userId: string, taskId: string, projectId?: string,
) {
  const task = await database.task.findFirst({
    where: { id: taskId, ...(projectId ? { projectId } : {}), project: { members: { some: { userId } } } },
  });
  if (!task) throw new ApiError(404, "TASK_NOT_FOUND", "Task not found.");
  return task;
}

export async function requireEligibleAssignee(
  database: Prisma.TransactionClient, projectId: string, assigneeId: string | null | undefined,
) {
  if (!assigneeId) return;
  const membership = await database.$queryRaw<{ id: string }[]>`
    SELECT id FROM "ProjectMember" WHERE "projectId" = ${projectId} AND "userId" = ${assigneeId} FOR KEY SHARE
  `;
  if (!membership.length) {
    throw new ApiError(400, "INVALID_ASSIGNEE", "The assignee must be a member of this project.");
  }
}
