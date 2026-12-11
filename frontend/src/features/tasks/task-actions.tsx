"use client";

import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDeletion } from "@/components/resources/confirm-deletion";
import { useDeleteTaskMutation } from "@/services/api";
import type { Task } from "@/types/resources";

export function TaskActions({ task, onEdit, onDeleted }: { task: Task; onEdit: () => void; onDeleted: () => void }) {
  const [remove, { isLoading }] = useDeleteTaskMutation();
  return <div className="flex flex-wrap gap-2">
    <Button variant="outline" size="sm" disabled={isLoading} onClick={onEdit} aria-label={`Edit ${task.title}`}>Edit task</Button>
    <ConfirmDeletion name={task.title} description="The task and its comments will be removed." busy={isLoading} onConfirm={async () => { await remove({ id: task.id, projectId: task.projectId }).unwrap(); toast.success("Task deleted."); onDeleted(); }} />
  </div>;
}
