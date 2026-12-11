import type { Prisma } from "@prisma/client";

export const memberUserSelect = { id: true, name: true, email: true, avatarUrl: true } satisfies Prisma.UserSelect;
export const projectCounts = { select: { tasks: true, members: true } } satisfies Prisma.ProjectCountOutputTypeDefaultArgs;
export const taskInclude = {
  project: { select: { id: true, name: true, status: true } },
  assignee: { select: memberUserSelect },
} satisfies Prisma.TaskInclude;
