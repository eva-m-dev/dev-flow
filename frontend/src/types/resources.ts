export const PROJECT_STATUSES = ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "ARCHIVED"] as const;
export const TASK_STATUSES = ["BACKLOG", "TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"] as const;
export const TASK_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export type ProjectStatus = typeof PROJECT_STATUSES[number];
export type TaskStatus = typeof TASK_STATUSES[number];
export type TaskPriority = typeof TASK_PRIORITIES[number];
export type ProjectRole = "OWNER" | "ADMIN" | "MEMBER";

export interface MemberUser { id: string; name: string; email: string; avatarUrl: string | null }
export interface ProjectMember { id: string; userId: string; role: ProjectRole; user: MemberUser }
export interface ProjectMemberProfile extends ProjectMember { createdAt: string }
export interface NotificationPreferences { taskAssignmentNotifications: boolean }
export interface TaskComment { id: string; content: string; createdAt: string; author: MemberUser }
export interface Activity { id: string; action: string; metadata: Record<string, unknown>; createdAt: string; actor: MemberUser | null }
export interface Notification { id: string; title: string; message: string; type: "TASK_ASSIGNED" | "PROJECT_INVITATION"; projectId: string | null; taskId: string | null; readAt: string | null; createdAt: string }
export interface DashboardOverview {
  totals: { totalProjects: number; activeProjects: number; openTasks: number; completedTasks: number; overdueTasks: number };
  upcoming: { id: string; title: string; deadline: string; kind: "task" | "project"; project: { id: string; name: string } }[];
  activity: { id: string; action: string; createdAt: string; actor: { name: string } | null; project: { id: string; name: string } }[];
  projects: { id: string; name: string; status: ProjectStatus; totalTasks: number; completedTasks: number }[];
}
export interface CompletionPoint { date: string; completed: number }
export interface Project {
  id: string; name: string; description: string; status: ProjectStatus; deadline: string | null;
  createdById: string; createdAt: string; updatedAt: string; currentRole: ProjectRole;
  _count: { tasks: number; members: number };
}
export interface ProjectDetail extends Project { members: ProjectMember[] }
export interface ProjectOption { id: string; name: string; status: ProjectStatus }
export interface Task {
  id: string; title: string; description: string; status: TaskStatus; priority: TaskPriority;
  deadline: string | null; completedAt: string | null; assigneeId: string | null; assignee: MemberUser | null;
  projectId: string; project: ProjectOption; createdById: string; createdAt: string; updatedAt: string;
}
export interface Page<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}
export interface ProjectInput { name: string; description: string; status: ProjectStatus; deadline: string | null }
export interface TaskInput {
  projectId: string; title: string; description: string; status: TaskStatus; priority: TaskPriority;
  deadline: string | null; assigneeId: string | null;
}
export interface ListQuery { page: number; pageSize: number; q?: string; sortBy?: string; sortOrder?: "asc" | "desc" }
export interface ProjectQuery extends ListQuery { status?: ProjectStatus }
export interface TaskQuery extends ListQuery {
  projectId?: string; status?: TaskStatus; priority?: TaskPriority; assigneeId?: string; overdue?: boolean;
}
export type TaskBoardQuery = Omit<TaskQuery, "page" | "pageSize">;
