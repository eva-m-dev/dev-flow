import { z } from "zod";
import { ProjectStatus, TaskPriority, TaskStatus } from "@prisma/client";

export const resourceId = z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/);
const deadline = z.iso.datetime({ offset: true }).nullable();
const pagination = {
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(12),
  q: z.string().trim().max(200).optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
};

export const projectQuerySchema = z.object({
  ...pagination,
  status: z.enum(ProjectStatus).optional(),
  sortBy: z.enum(["name", "createdAt", "updatedAt", "deadline"]).default("updatedAt"),
}).strict();

export const taskQuerySchema = z.object({
  ...pagination,
  projectId: resourceId.optional(),
  status: z.enum(TaskStatus).optional(),
  priority: z.enum(TaskPriority).optional(),
  assigneeId: z.union([z.literal("unassigned"), resourceId]).optional(),
  overdue: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  sortBy: z.enum(["title", "createdAt", "updatedAt", "deadline", "priority"]).default("updatedAt"),
}).strict();
export const taskBoardQuerySchema = taskQuerySchema.omit({ page: true, pageSize: true });

const projectFields = {
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(10_000),
  status: z.enum(ProjectStatus),
  deadline,
};
export const createProjectSchema = z.object({
  ...projectFields,
  description: projectFields.description.default(""),
  status: projectFields.status.default("PLANNING"),
  deadline: deadline.default(null),
}).strict();
export const updateProjectSchema = z.object(projectFields).partial().strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field to update");

const taskFields = {
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(20_000),
  status: z.enum(TaskStatus),
  priority: z.enum(TaskPriority),
  assigneeId: resourceId.nullable(),
  deadline,
};
export const createTaskSchema = z.object({
  ...taskFields,
  projectId: resourceId,
  description: taskFields.description.default(""),
  status: taskFields.status.default("BACKLOG"),
  priority: taskFields.priority.default("MEDIUM"),
  assigneeId: taskFields.assigneeId.default(null),
  deadline: deadline.default(null),
}).strict();
export const createNestedTaskSchema = createTaskSchema.omit({ projectId: true });
export const updateTaskSchema = z.object(taskFields).partial().strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field to update");

export type ProjectQuery = z.infer<typeof projectQuerySchema>;
export type TaskQuery = z.infer<typeof taskQuerySchema>;
export type TaskBoardQuery = z.infer<typeof taskBoardQuerySchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
