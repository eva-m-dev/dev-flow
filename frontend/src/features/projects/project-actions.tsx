"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDeletion } from "@/components/resources/confirm-deletion";
import { useDeleteProjectMutation, useUpdateProjectMutation } from "@/services/api";
import { errorMessage } from "@/services/auth-api";
import type { Project } from "@/types/resources";

export function ProjectActions({ project, onEdit, onDeleted }: { project: Project; onEdit: () => void; onDeleted: () => void }) {
  const [update, updateState] = useUpdateProjectMutation();
  const [remove, removeState] = useDeleteProjectMutation();
  const [error, setError] = useState<string>();
  if (project.currentRole === "MEMBER") return <p className="text-xs text-muted-foreground">Member access: project changes require an Owner or Admin.</p>;
  const busy = updateState.isLoading || removeState.isLoading;
  async function archive() {
    setError(undefined);
    try { await update({ id: project.id, input: { status: "ARCHIVED" } }).unwrap(); toast.success("Project archived."); }
    catch (failure) { const message = errorMessage(failure); setError(message); toast.error(message); }
  }
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" disabled={busy} onClick={onEdit} aria-label={`Edit ${project.name}`}>Edit project</Button>
      {project.status !== "ARCHIVED" && <Button variant="outline" size="sm" disabled={busy} aria-busy={updateState.isLoading} onClick={archive}>{updateState.isLoading ? "Archiving..." : "Archive"}</Button>}
      {project.currentRole === "OWNER" && <ConfirmDeletion name={project.name} description="The project, its tasks, comments, and memberships will be removed." busy={busy} onConfirm={async () => { await remove(project.id).unwrap(); toast.success("Project deleted."); onDeleted(); }} />}
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}
