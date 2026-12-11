import { z } from "zod";
import { PROJECT_STATUSES, TASK_PRIORITIES, TASK_STATUSES } from "@/types/resources";

export const projectStatusSchema = z.enum(PROJECT_STATUSES);
export const taskStatusSchema = z.enum(TASK_STATUSES);
export const taskPrioritySchema = z.enum(TASK_PRIORITIES);
const deadline = z.string().refine((value) => !value || Number.isFinite(new Date(value).getTime()), "Enter a valid deadline");
export const projectFormSchema = z.object({
  name: z.string().trim().min(2, "Enter at least 2 characters").max(120),
  description: z.string().trim().max(10_000),
  status: projectStatusSchema,
  deadline,
});
export const taskFormSchema = z.object({
  projectId: z.string().min(1, "Choose a project"),
  title: z.string().trim().min(2, "Enter at least 2 characters").max(200),
  description: z.string().trim().max(20_000),
  status: taskStatusSchema,
  priority: taskPrioritySchema,
  deadline,
  assigneeId: z.string(),
});
export type ProjectFormValues = z.infer<typeof projectFormSchema>;
export type TaskFormValues = z.infer<typeof taskFormSchema>;

export function localDeadline(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function apiDeadline(value: string, original?: string | null) {
  if (!value) return null;
  if (original && value === localDeadline(original)) return original;
  return new Date(value).toISOString();
}

export function displayLabel(value: string) {
  return value.toLowerCase().split("_").map((word) => word[0]?.toUpperCase() + word.slice(1)).join(" ");
}

export function displayDate(value: string | null) {
  return value ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "No deadline";
}
