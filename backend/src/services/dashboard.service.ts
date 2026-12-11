import type { PrismaClient } from "@prisma/client";
import { publicUserSelect } from "../types/auth.ts";

const dayMs = 24 * 60 * 60 * 1000;

export function createDashboardService(database: PrismaClient) {
  return {
    overview(userId: string) {
      const now = new Date();
      const upcomingEnd = new Date(now.getTime() + 7 * dayMs);
      return database.$transaction(async (tx) => {
        const projectsWhere = { members: { some: { userId } } };
        const tasksWhere = { project: projectsWhere };
        const [totalProjects, activeProjects, openTasks, completedTasks, overdueTasks, upcomingTasks, upcomingProjects, activity, projects] = await Promise.all([
          tx.project.count({ where: projectsWhere }),
          tx.project.count({ where: { ...projectsWhere, status: "ACTIVE" } }),
          tx.task.count({ where: { ...tasksWhere, status: { not: "DONE" } } }),
          tx.task.count({ where: { ...tasksWhere, status: "DONE" } }),
          tx.task.count({ where: { ...tasksWhere, status: { not: "DONE" }, deadline: { lt: now } } }),
          tx.task.findMany({
            where: { ...tasksWhere, status: { not: "DONE" }, deadline: { gte: now, lt: upcomingEnd } },
            select: { id: true, title: true, deadline: true, project: { select: { id: true, name: true } } },
            orderBy: [{ deadline: "asc" }, { id: "asc" }], take: 6,
          }),
          tx.project.findMany({
            where: { ...projectsWhere, status: { notIn: ["COMPLETED", "ARCHIVED"] }, deadline: { gte: now, lt: upcomingEnd } },
            select: { id: true, name: true, deadline: true },
            orderBy: [{ deadline: "asc" }, { id: "asc" }], take: 6,
          }),
          tx.activityLog.findMany({
            where: { project: projectsWhere },
            select: { id: true, action: true, createdAt: true, actor: { select: { name: true } }, project: { select: { id: true, name: true } } },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 6,
          }),
          tx.project.findMany({
            where: projectsWhere,
            select: { id: true, name: true, status: true, _count: { select: { tasks: true } } },
            orderBy: [{ updatedAt: "desc" }, { id: "asc" }], take: 6,
          }),
        ]);
        const completedByProject = await tx.task.groupBy({
          by: ["projectId"], where: { projectId: { in: projects.map((project) => project.id) }, status: "DONE", ...tasksWhere },
          _count: { _all: true },
        });
        const counts = new Map(completedByProject.map((row) => [row.projectId, row._count._all]));
        const upcoming = [
          ...upcomingTasks.map((task) => ({ ...task, kind: "task" as const })),
          ...upcomingProjects.map((project) => ({ id: project.id, title: project.name, deadline: project.deadline, project: { id: project.id, name: project.name }, kind: "project" as const })),
        ].map((item) => {
          if (!item.deadline) throw new Error("Upcoming deadline must be set.");
          return { ...item, deadline: item.deadline };
        }).sort((a, b) => a.deadline.getTime() - b.deadline.getTime() || a.id.localeCompare(b.id)).slice(0, 6);
        return {
          totals: { totalProjects, activeProjects, openTasks, completedTasks, overdueTasks },
          upcoming, activity,
          projects: projects.map(({ _count, ...project }) => ({ ...project, totalTasks: _count.tasks, completedTasks: counts.get(project.id) ?? 0 })),
        };
      }, { isolationLevel: "RepeatableRead" });
    },
    async analytics(userId: string) {
      const now = new Date();
      const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
      const start = new Date(today - 29 * dayMs);
      const end = new Date(today + dayMs);
      const rows = await database.$queryRaw<{ day: string; count: number }[]>`
        SELECT to_char(task."completedAt", 'YYYY-MM-DD') AS day, count(*)::int AS count
        FROM "Task" AS task
        WHERE task.status = 'DONE'
          AND task."completedAt" >= (${start.toISOString()}::timestamptz AT TIME ZONE 'UTC')
          AND task."completedAt" < (${end.toISOString()}::timestamptz AT TIME ZONE 'UTC')
          AND EXISTS (SELECT 1 FROM "ProjectMember" AS member WHERE member."projectId" = task."projectId" AND member."userId" = ${userId})
        GROUP BY 1
      `;
      const counts = new Map(rows.map(({ day, count }) => [day, count]));
      return Array.from({ length: 30 }, (_, index) => {
        const date = new Date(start.getTime() + index * dayMs).toISOString().slice(0, 10);
        return { date, completed: counts.get(date) ?? 0 };
      });
    },
    updateTheme(userId: string, theme: "SYSTEM" | "LIGHT" | "DARK") {
      return database.user.update({ where: { id: userId }, data: { theme }, select: publicUserSelect });
    },
  };
}
