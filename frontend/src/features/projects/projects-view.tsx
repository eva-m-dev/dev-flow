"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/resources/resource-fields";
import { ResourceEmpty, ResourceError, ResourceLoading } from "@/components/resources/resource-states";
import { Pagination } from "@/components/resources/pagination";
import { displayDate, displayLabel, projectStatusSchema } from "@/lib/resource-validation";
import { useProjectsQuery } from "@/services/api";
import { PROJECT_STATUSES, type Project, type ProjectQuery } from "@/types/resources";
import { ProjectEditor } from "./project-editor";
import { ProjectActions } from "./project-actions";

const initialQuery: ProjectQuery = { page: 1, pageSize: 12, sortBy: "updatedAt", sortOrder: "desc" };

export function ProjectsView() {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [search, setSearch] = useState("");
  const [editor, setEditor] = useState<{ project: Project | null } | null>(null);
  const { currentData, error, isFetching, refetch } = useProjectsQuery(query);
  function filter(input: Partial<ProjectQuery>) { setQuery((current) => ({ ...current, ...input, page: 1 })); }
  function reset() { setSearch(""); setQuery(initialQuery); }
  const filtered = Boolean(query.q || query.status);
  return <section>
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><h1 className="text-3xl font-semibold tracking-tight">Projects</h1><p className="mt-2 text-sm text-muted-foreground">Organize your releases and manage project work.</p></div>
      <Button onClick={() => setEditor({ project: null })}><Plus aria-hidden="true" />Create project</Button>
    </div>
    <form aria-label="Project filters" onSubmit={(event) => { event.preventDefault(); filter({ q: search.trim() || undefined }); }} className="my-6 space-y-4 rounded-xl border p-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-48 space-y-2"><Label htmlFor="project-search">Search projects</Label><Input id="project-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or description" className="h-10" /></div>
        <Button variant="outline" type="submit">Search</Button><Button variant="ghost" type="button" onClick={reset}>Reset filters</Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField label="Filter project status" value={query.status ?? ""} onChange={(event) => filter({ status: event.target.value ? projectStatusSchema.parse(event.target.value) : undefined })}>
          <option value="">All statuses</option>{PROJECT_STATUSES.map((status) => <option key={status} value={status}>{displayLabel(status)}</option>)}
        </SelectField>
        <SelectField label="Sort projects by" value={query.sortBy} onChange={(event) => filter({ sortBy: event.target.value })}>
          <option value="updatedAt">Last updated</option><option value="createdAt">Created date</option><option value="name">Name</option><option value="deadline">Deadline</option>
        </SelectField>
        <SelectField label="Project sort order" value={query.sortOrder} onChange={(event) => filter({ sortOrder: event.target.value === "asc" ? "asc" : "desc" })}>
          <option value="desc">Descending</option><option value="asc">Ascending</option>
        </SelectField>
      </div>
    </form>
    {isFetching && currentData && <p role="status" className="mb-3 text-xs text-muted-foreground">Refreshing projects...</p>}
    {error ? <ResourceError error={error} retry={refetch} title="Unable to load projects" /> : !currentData ? <ResourceLoading label="projects" /> :
      currentData.data.length === 0 ? <ResourceEmpty title={filtered ? "No matching projects" : "No projects yet"} description={filtered ? "Try another search or reset your filters." : query.page > 1 ? "There are no results on this page. Return to the first page." : "Create your first project to start planning work."}>
        {filtered ? <Button variant="outline" onClick={reset}>Clear filters</Button> : query.page > 1 ? <Button onClick={() => filter({})}>First page</Button> : <Button onClick={() => setEditor({ project: null })}>Create your first project</Button>}
      </ResourceEmpty> :
      <div className="grid gap-4 sm:grid-cols-2">
        {currentData.data.map((project) => <article key={project.id} className="flex min-w-0 flex-col rounded-xl border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <Link href={`/projects/${project.id}`} className="min-w-0 break-words text-base font-semibold hover:underline">{project.name}</Link>
            <span className="shrink-0 rounded-md border px-2 py-1 text-[11px] text-muted-foreground">{displayLabel(project.status)}</span>
          </div>
          <p className="mt-3 line-clamp-3 break-words text-sm leading-6 text-muted-foreground">{project.description || "No description provided."}</p>
          <dl className="my-5 grid gap-2 text-xs text-muted-foreground">
            <div className="flex flex-wrap gap-2"><dt>Tasks:</dt><dd>{project._count.tasks}</dd><dt className="ml-2">Members:</dt><dd>{project._count.members}</dd></div>
            <div className="flex flex-wrap gap-2"><dt>Deadline:</dt><dd>{displayDate(project.deadline)}</dd></div>
            <div className="flex flex-wrap gap-2"><dt>Your role:</dt><dd>{displayLabel(project.currentRole)}</dd></div>
          </dl>
          <div className="mt-auto border-t pt-4"><ProjectActions project={project} onEdit={() => setEditor({ project })} onDeleted={() => filter({})} /></div>
        </article>)}
      </div>}
    {currentData && !error && <Pagination meta={currentData.meta} busy={isFetching} onPage={(page) => setQuery((current) => ({ ...current, page }))} onPageSize={(pageSize) => filter({ pageSize })} />}
    {editor && <ProjectEditor project={editor.project} onClose={() => setEditor(null)} onSaved={(project) => { setEditor(null); if (!editor.project) router.push(`/projects/${project.id}`); }} />}
  </section>;
}
