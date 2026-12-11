"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { ResourceError, ResourceLoading } from "@/components/resources/resource-states";
import { displayDate, displayLabel } from "@/lib/resource-validation";
import { useProjectQuery } from "@/services/api";
import { TasksView } from "@/features/tasks/tasks-view";
import { ProjectActions } from "./project-actions";
import { ProjectEditor } from "./project-editor";
import { ProjectMembers } from "@/features/collaboration/project-members";
import { ProjectActivity } from "@/features/collaboration/project-activity";

export function ProjectDetailView({ id }: { id: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const { currentData: project, error, isFetching, refetch } = useProjectQuery(id);
  return <section className="space-y-6">
    <Link href="/projects" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft aria-hidden="true" className="size-4" />All projects</Link>
    {error ? <ResourceError error={error} retry={refetch} title="Project unavailable" /> : !project ? <ResourceLoading label="project" /> : <>
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4"><h1 className="min-w-0 break-words text-3xl font-semibold tracking-tight">{project.name}</h1><span className="rounded-md border px-3 py-1 text-sm">{displayLabel(project.status)}</span></div>
        <p className="whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">{project.description || "No description provided."}</p>
        <ProjectActions project={project} onEdit={() => setEditing(true)} onDeleted={() => router.push("/projects")} />
        {isFetching && <p role="status" className="text-xs text-muted-foreground">Refreshing project...</p>}
      </div>
      <dl className="grid gap-4 rounded-xl border p-5 text-sm sm:grid-cols-2">
        <div><dt className="text-xs text-muted-foreground">Deadline</dt><dd className="mt-2">{displayDate(project.deadline)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Your role</dt><dd className="mt-2">{displayLabel(project.currentRole)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Created</dt><dd className="mt-2">{displayDate(project.createdAt)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Last updated</dt><dd className="mt-2">{displayDate(project.updatedAt)}</dd></div>
      </dl>
      <ProjectMembers project={project} />
      <ProjectActivity projectId={project.id} />
      <div className="border-t pt-8"><TasksView key={project.id} projectId={project.id} /></div>
      {editing && <ProjectEditor project={project} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />}
    </>}
  </section>;
}
