"use client";

import Link from "next/link";
import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { CalendarDays, GripVertical, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { displayDate, displayLabel, taskStatusSchema } from "@/lib/resource-validation";
import { cn } from "@/lib/utils";
import { TASK_STATUSES, type Task, type TaskStatus } from "@/types/resources";

export function KanbanCardContent({ task, now }: { task: Task; now: number }) {
  const overdue = task.status !== "DONE" && task.deadline !== null && new Date(task.deadline).getTime() < now;
  const initials = task.assignee?.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  return <>
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <span className={cn("rounded border px-1.5 py-0.5 text-[10px] font-medium", task.priority === "URGENT" ? "border-destructive/30 text-destructive" : "text-muted-foreground")}>{displayLabel(task.priority)}</span>
      <span className="min-w-0 truncate text-[11px] text-muted-foreground" title={task.project.name}>{task.project.name}</span>
    </div>
    {task.description && <p className="mt-2 line-clamp-2 break-words text-xs leading-5 text-muted-foreground">{task.description}</p>}
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
      <span className={cn("flex items-center gap-1", overdue && "text-destructive")} title={displayDate(task.deadline)}>
        <CalendarDays aria-hidden="true" className="size-3" />
        {task.deadline ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(task.deadline)) : "No deadline"}
        {overdue && <span className="sr-only">Overdue</span>}
      </span>
      <span className="flex min-w-0 items-center gap-1.5" title={task.assignee?.email}>
        {initials && <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[9px] font-medium">{initials}</span>}
        <span className="max-w-28 truncate">{task.assignee?.name ?? "Unassigned"}</span>
      </span>
    </div>
  </>;
}

export function KanbanCard({ task, disabled, now, onEdit, onMove }: {
  task: Task; disabled: boolean; onEdit: (task: Task) => void; onMove: (task: Task, status: TaskStatus) => Promise<void>;
  now: number;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } = useDraggable({
    id: task.id, data: { status: task.status, title: task.title }, disabled,
  });
  return <article ref={setNodeRef} aria-label={task.title}
    style={{ transform: CSS.Translate.toString(transform) }}
    className={cn("min-w-0 rounded-lg border bg-card p-3 transition-[box-shadow,opacity] hover:border-ring/50", isDragging && "opacity-30")}>
    <div className="flex items-start gap-1">
      <Link href={`/tasks/${task.id}`} className="min-w-0 flex-1 break-words text-sm font-medium leading-5 hover:underline">{task.title}</Link>
      <Button variant="ghost" size="icon" className="size-6 shrink-0 text-muted-foreground" disabled={disabled} onClick={() => onEdit(task)} aria-label={`Edit ${task.title}`}><Pencil aria-hidden="true" className="size-3" /></Button>
      <button ref={setActivatorNodeRef} {...attributes} {...listeners} type="button" disabled={disabled}
        aria-label={`Drag ${task.title}`} className="flex size-6 shrink-0 touch-none cursor-grab items-center justify-center rounded text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-40 active:cursor-grabbing">
        <GripVertical aria-hidden="true" className="size-4" />
      </button>
    </div>
    <KanbanCardContent task={task} now={now} />
    <select aria-label={`Move ${task.title}`} value={task.status} disabled={disabled}
      onChange={(event) => { void onMove(task, taskStatusSchema.parse(event.target.value)); }}
      className="mt-3 h-7 w-full rounded border border-input bg-background px-2 text-[11px] text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
      {TASK_STATUSES.map((status) => <option key={status} value={status}>Move to {displayLabel(status)}</option>)}
    </select>
  </article>;
}
