import type { Prisma, PrismaClient } from "@prisma/client";
import type { CreateTaskInput, TaskBoardQuery, TaskQuery, UpdateTaskInput } from "../validators/resource.validators.ts";
import { requireEligibleAssignee, requireProjectAccess, requireTaskAccess } from "./permissions.service.ts";
import { taskInclude } from "../types/resources.ts";
import { paginationMeta } from "../utils/pagination.ts";

function taskWhere(userId: string, query: TaskBoardQuery, projectId?: string): Prisma.TaskWhereInput {
  const scope = projectId ?? query.projectId;
  return {
    project: { members: { some: { userId } } },
    ...(scope ? { projectId: scope } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.priority ? { priority: query.priority } : {}),
    ...(query.assigneeId ? { assigneeId: query.assigneeId === "unassigned" ? null : query.assigneeId } : {}),
    ...(query.q ? { OR: [
      { title: { contains: query.q, mode: "insensitive" } },
      { description: { contains: query.q, mode: "insensitive" } },
    ] } : {}),
    ...(query.overdue ? { deadline: { lt: new Date() }, AND: [{ status: { not: "DONE" } }] } : {}),
  };
}

function taskOrderBy(query: TaskBoardQuery): Prisma.TaskOrderByWithRelationInput[] {
  const order: Prisma.TaskOrderByWithRelationInput = query.sortBy === "deadline"
    ? { deadline: { sort: query.sortOrder, nulls: "last" } }
    : { [query.sortBy]: query.sortOrder };
  return [order, { id: "asc" }];
}

async function notifyAssignment(transaction: Prisma.TransactionClient, actorId: string, task: { id: string; projectId: string; title: string; assigneeId: string | null }) {
  if (!task.assigneeId || task.assigneeId === actorId) return;
  await transaction.$queryRaw`SELECT id FROM "User" WHERE id = ${task.assigneeId} FOR SHARE`;
  const recipient = await transaction.user.findUniqueOrThrow({
    where: { id: task.assigneeId }, select: { taskAssignmentNotifications: true },
  });
  if (recipient.taskAssignmentNotifications) await transaction.notification.create({ data: {
    userId: task.assigneeId, projectId: task.projectId, taskId: task.id, type: "TASK_ASSIGNED",
    title: "Task assigned", message: `You were assigned ${task.title}.`,
  } });
}

export function createTasksService(database: PrismaClient) {
  async function get(transaction: Prisma.TransactionClient, userId: string, taskId: string, projectId?: string) {
    await requireTaskAccess(transaction, userId, taskId, projectId);
    return transaction.task.findUniqueOrThrow({ where: { id: taskId }, include: taskInclude });
  }
  return {
    board(userId: string, query: TaskBoardQuery) {
      return database.$transaction(async (transaction) => {
        if (query.projectId) await requireProjectAccess(transaction, userId, query.projectId);
        return transaction.task.findMany({
          where: taskWhere(userId, query), orderBy: taskOrderBy(query), include: taskInclude,
        });
      }, { isolationLevel: "RepeatableRead" });
    },
    async list(userId: string, query: TaskQuery, projectId?: string) {
      return database.$transaction(async (transaction) => {
        const scope = projectId ?? query.projectId;
        if (scope) await requireProjectAccess(transaction, userId, scope);
        const where = taskWhere(userId, query, projectId);
        const [total, tasks] = await Promise.all([
          transaction.task.count({ where }),
          transaction.task.findMany({
            where, orderBy: taskOrderBy(query), skip: (query.page - 1) * query.pageSize, take: query.pageSize, include: taskInclude,
          }),
        ]);
        return { data: tasks, meta: paginationMeta(query.page, query.pageSize, total) };
      }, { isolationLevel: "RepeatableRead" });
    },
    get(userId: string, taskId: string, projectId?: string) {
      return database.$transaction((transaction) => get(transaction, userId, taskId, projectId), { isolationLevel: "RepeatableRead" });
    },
    create(userId: string, input: CreateTaskInput) {
      return database.$transaction(async (transaction) => {
        await requireProjectAccess(transaction, userId, input.projectId);
        await requireEligibleAssignee(transaction, input.projectId, input.assigneeId);
        const task = await transaction.task.create({
          data: {
            ...input, createdById: userId, deadline: input.deadline ? new Date(input.deadline) : null,
            completedAt: input.status === "DONE" ? new Date() : null,
          },
          include: taskInclude,
        });
        await transaction.activityLog.create({ data: { projectId: task.projectId, actorId: userId, action: "TASK_CREATED", metadata: { taskId: task.id, taskTitle: task.title } } });
        await notifyAssignment(transaction, userId, task);
        return task;
      });
    },
    update(userId: string, taskId: string, input: UpdateTaskInput, projectId?: string) {
      return database.$transaction(async (transaction) => {
        const task = await requireTaskAccess(transaction, userId, taskId, projectId);
        await requireEligibleAssignee(transaction, task.projectId, input.assigneeId);
        const { deadline, title, description, status, priority, assigneeId } = input;
        const updated = await transaction.task.update({
          where: { id: taskId, projectId: task.projectId, project: { members: { some: { userId } } } },
          data: {
            ...(title !== undefined ? { title } : {}),
            ...(description !== undefined ? { description } : {}),
            ...(status !== undefined ? { status } : {}),
            ...(priority !== undefined ? { priority } : {}),
            ...(assigneeId !== undefined ? { assigneeId } : {}),
            ...(deadline !== undefined ? { deadline: deadline ? new Date(deadline) : null } : {}),
            ...(status !== undefined ? { completedAt: status === "DONE" ? (task.status === "DONE" ? task.completedAt : null) ?? new Date() : null } : {}),
          },
          include: taskInclude,
        });
        await transaction.activityLog.create({ data: { projectId: task.projectId, actorId: userId, action: "TASK_UPDATED", metadata: { taskId: task.id, taskTitle: updated.title, ...(status !== undefined && status !== task.status ? { status } : {}) } } });
        if (updated.assigneeId !== task.assigneeId) await notifyAssignment(transaction, userId, updated);
        return updated;
      });
    },
    delete(userId: string, taskId: string, projectId?: string) {
      return database.$transaction(async (transaction) => {
        const task = await requireTaskAccess(transaction, userId, taskId, projectId);
        await transaction.task.delete({
          where: { id: taskId, projectId: task.projectId, project: { members: { some: { userId } } } },
        });
        await transaction.activityLog.create({ data: { projectId: task.projectId, actorId: userId, action: "TASK_DELETED", metadata: { taskTitle: task.title } } });
      });
    },
  };
}
