import type { Prisma, PrismaClient } from "@prisma/client";
import type { CreateProjectInput, ProjectQuery, UpdateProjectInput } from "../validators/resource.validators.ts";
import { requireProjectAccess, PROJECT_MANAGERS } from "./permissions.service.ts";
import { memberUserSelect, projectCounts } from "../types/resources.ts";
import { paginationMeta } from "../utils/pagination.ts";
import { ApiError } from "../utils/api-error.ts";

export function createProjectsService(database: PrismaClient) {
  async function get(database: Prisma.TransactionClient, userId: string, projectId: string) {
    const { role } = await requireProjectAccess(database, userId, projectId);
    const project = await database.project.findUniqueOrThrow({
      where: { id: projectId },
      include: { _count: projectCounts, members: { include: { user: { select: memberUserSelect } }, orderBy: { createdAt: "asc" } } },
    });
    return { ...project, currentRole: role };
  }
  return {
    async list(userId: string, query: ProjectQuery) {
      const where: Prisma.ProjectWhereInput = {
        members: { some: { userId } },
        ...(query.status ? { status: query.status } : {}),
        ...(query.q ? { OR: [
          { name: { contains: query.q, mode: "insensitive" } },
          { description: { contains: query.q, mode: "insensitive" } },
        ] } : {}),
      };
      const orderBy: Prisma.ProjectOrderByWithRelationInput = query.sortBy === "deadline"
        ? { deadline: { sort: query.sortOrder, nulls: "last" } }
        : { [query.sortBy]: query.sortOrder };
      return database.$transaction(async (transaction) => {
        const [total, projects] = await Promise.all([
          transaction.project.count({ where }),
          transaction.project.findMany({
            where, orderBy: [orderBy, { id: "asc" }], skip: (query.page - 1) * query.pageSize, take: query.pageSize,
            include: { _count: projectCounts, members: { where: { userId }, select: { role: true } } },
          }),
        ]);
        return {
          data: projects.map(({ members, ...project }) => {
            const membership = members[0];
            if (!membership) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project not found.");
            return { ...project, currentRole: membership.role };
          }),
          meta: paginationMeta(query.page, query.pageSize, total),
        };
      }, { isolationLevel: "RepeatableRead" });
    },
    options(userId: string) {
      return database.project.findMany({
        where: { members: { some: { userId } } },
        select: { id: true, name: true, status: true },
        orderBy: [{ name: "asc" }, { id: "asc" }],
      });
    },
    get(userId: string, projectId: string) {
      return database.$transaction((transaction) => get(transaction, userId, projectId), { isolationLevel: "RepeatableRead" });
    },
    create(userId: string, input: CreateProjectInput) {
      return database.$transaction(async (transaction) => {
        const project = await transaction.project.create({
          data: {
            ...input, deadline: input.deadline ? new Date(input.deadline) : null, createdById: userId,
            members: { create: { userId, role: "OWNER" } },
          },
        });
        await transaction.activityLog.create({ data: { projectId: project.id, actorId: userId, action: "PROJECT_CREATED" } });
        return get(transaction, userId, project.id);
      });
    },
    update(userId: string, projectId: string, input: UpdateProjectInput) {
      return database.$transaction(async (transaction) => {
        await requireProjectAccess(transaction, userId, projectId, PROJECT_MANAGERS);
        const { deadline, name, description, status } = input;
        await transaction.project.update({
          where: { id: projectId, members: { some: { userId, role: { in: PROJECT_MANAGERS } } } },
          data: {
            ...(name !== undefined ? { name } : {}),
            ...(description !== undefined ? { description } : {}),
            ...(status !== undefined ? { status } : {}),
            ...(deadline !== undefined ? { deadline: deadline ? new Date(deadline) : null } : {}),
          },
        });
        await transaction.activityLog.create({ data: { projectId, actorId: userId, action: "PROJECT_UPDATED" } });
        return get(transaction, userId, projectId);
      });
    },
    delete(userId: string, projectId: string) {
      return database.$transaction(async (transaction) => {
        await requireProjectAccess(transaction, userId, projectId, ["OWNER"]);
        await transaction.project.delete({ where: { id: projectId, members: { some: { userId, role: "OWNER" } } } });
      });
    },
  };
}
