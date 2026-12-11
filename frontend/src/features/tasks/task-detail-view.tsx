"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { ResourceError, ResourceLoading } from "@/components/resources/resource-states";
import { displayDate, displayLabel } from "@/lib/resource-validation";
import { useTaskQuery } from "@/services/api";
import { TaskActions } from "./task-actions";
import { TaskEditor } from "./task-editor";
import { TaskComments } from "@/features/collaboration/task-comments";

export function TaskDetailView({ id }: { id: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const { currentData: task, error, isFetching, refetch } = useTaskQuery(id);
  return <section className="space-y-6">
    <Link href="/tasks" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft aria-hidden="true" className="size-4" />All tasks</Link>
    {error ? <ResourceError error={error} retry={refetch} title="Task unavailable" /> : !task ? <ResourceLoading label="task" /> : <>
      <h1 className="break-words text-3xl font-semibold tracking-tight">{task.title}</h1>
      <div className="flex flex-wrap gap-2"><span className="rounded-md border px-3 py-1 text-sm">{displayLabel(task.status)}</span><span className="rounded-md border px-3 py-1 text-sm">{displayLabel(task.priority)} priority</span></div>
      <p className="whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">{task.description || "No description provided."}</p>
      <TaskActions task={task} onEdit={() => setEditing(true)} onDeleted={() => router.push(`/projects/${task.projectId}`)} />
      {isFetching && <p role="status" className="text-xs text-muted-foreground">Refreshing task...</p>}
      <dl className="grid gap-4 rounded-xl border p-5 text-sm sm:grid-cols-2">
        <div><dt className="text-xs text-muted-foreground">Project</dt><dd className="mt-2 break-words"><Link href={`/projects/${task.projectId}`} className="hover:underline">{task.project.name}</Link></dd></div>
        <div><dt className="text-xs text-muted-foreground">Assignee</dt><dd className="mt-2 break-words">{task.assignee ? `${task.assignee.name} (${task.assignee.email})` : "Unassigned"}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Deadline</dt><dd className="mt-2">{displayDate(task.deadline)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Completed</dt><dd className="mt-2">{task.completedAt ? displayDate(task.completedAt) : "Not completed"}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Created</dt><dd className="mt-2">{displayDate(task.createdAt)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Last updated</dt><dd className="mt-2">{displayDate(task.updatedAt)}</dd></div>
      </dl>
      <TaskComments taskId={task.id} projectId={task.projectId} />
      {editing && <TaskEditor task={task} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />}
    </>}
  </section>;
}
