"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Columns3, List, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/resources/resource-fields";
import { ResourceEmpty, ResourceError, ResourceLoading } from "@/components/resources/resource-states";
import { Pagination } from "@/components/resources/pagination";
import { displayDate, displayLabel, taskPrioritySchema, taskStatusSchema } from "@/lib/resource-validation";
import { useMoveTaskMutation, useProjectOptionsQuery, useProjectQuery, useTasksQuery } from "@/services/api";
import { errorMessage } from "@/services/auth-api";
import { useAppSelector } from "@/store/hooks";
import { TASK_PRIORITIES, TASK_STATUSES, type Task, type TaskQuery, type TaskStatus } from "@/types/resources";
import { KanbanBoard } from "@/features/kanban/kanban-board";
import { TaskEditor } from "./task-editor";
import { TaskActions } from "./task-actions";

const initialQuery: TaskQuery = { page: 1, pageSize: 12, sortBy: "updatedAt", sortOrder: "desc" };

export function TasksView({ projectId, initialView = "list" }: { projectId?: string; initialView?: "list" | "board" }) {
  const router = useRouter();
  const userId = useAppSelector((state) => state.auth.userId);
  const [query, setQuery] = useState(initialQuery);
  const [search, setSearch] = useState("");
  const [editor, setEditor] = useState<{ task: Task | null; status?: TaskStatus } | null>(null);
  const [view, setView] = useState(initialView);
  const [moveError, setMoveError] = useState<string>();
  const [move, { isLoading: moving }] = useMoveTaskMutation({ fixedCacheKey: "kanban-task-move" });
  const movePending = useRef(false);
  const scope = projectId ?? query.projectId;
  const options = useProjectOptionsQuery(undefined, { skip: Boolean(projectId) });
  const project = useProjectQuery(scope ?? "", { skip: !scope });
  const { currentData, error, isFetching, refetch } = useTasksQuery({ ...query, projectId: scope }, { skip: view === "board" });
  async function moveTask(task: Task, status: TaskStatus) {
    if (task.status === status || moving || movePending.current) return;
    movePending.current = true;
    setMoveError(undefined);
    try { await move({ task, status }).unwrap(); toast.success(`Task moved to ${displayLabel(status)}.`); }
    catch (failure) {
      const message = `Unable to save move. ${errorMessage(failure)} The optimistic change was reverted.`;
      setMoveError(message); toast.error(message);
    } finally { movePending.current = false; }
  }
  function filter(input: Partial<TaskQuery>) { setQuery((current) => ({ ...current, ...input, page: 1 })); }
  function reset() { setSearch(""); setQuery(initialQuery); }
  const filtered = Boolean(query.q || query.status || query.priority || query.projectId || query.assigneeId || query.overdue);
  const title = projectId ? <h2 className="text-xl font-semibold">Project tasks</h2> : <h1 className="text-3xl font-semibold tracking-tight">Tasks</h1>;
  return <section>
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>{title}<p className="mt-2 text-sm text-muted-foreground">{projectId ? "Manage tasks with everyone in this project." : "Track work across projects you belong to."}</p></div>
      <div className="flex flex-wrap gap-3">
        <div role="group" aria-label="Task view" className="flex rounded-lg border p-0.5">
          <Button variant={view === "list" ? "secondary" : "ghost"} size="sm" aria-pressed={view === "list"} disabled={moving} onClick={() => { setView("list"); setMoveError(undefined); }}><List aria-hidden="true" />List</Button>
          <Button variant={view === "board" ? "secondary" : "ghost"} size="sm" aria-pressed={view === "board"} disabled={moving} onClick={() => { setView("board"); setMoveError(undefined); }}><Columns3 aria-hidden="true" />Board</Button>
        </div>
        <Button disabled={moving} onClick={() => setEditor({ task: null })}><Plus aria-hidden="true" />Create task</Button>
      </div>
    </div>
    <form aria-label="Task filters" onSubmit={(event) => { event.preventDefault(); filter({ q: search.trim() || undefined }); }} className="my-6 rounded-xl border p-4">
      <fieldset disabled={moving} className="space-y-4 disabled:opacity-60">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-48 space-y-2"><Label htmlFor="task-search">Search tasks</Label><Input id="task-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Title or description" className="h-10" /></div>
        <Button variant="outline" type="submit">Search</Button><Button variant="ghost" type="button" onClick={reset}>Reset filters</Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {!projectId && <SelectField label="Filter task project" value={query.projectId ?? ""} disabled={options.isFetching} onChange={(event) => filter({ projectId: event.target.value || undefined, assigneeId: undefined })}>
          <option value="">{options.isLoading ? "Loading projects..." : "All projects"}</option>{options.data?.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
        </SelectField>}
        <SelectField label="Filter task status" value={query.status ?? ""} onChange={(event) => filter({ status: event.target.value ? taskStatusSchema.parse(event.target.value) : undefined })}>
          <option value="">All statuses</option>{TASK_STATUSES.map((status) => <option key={status} value={status}>{displayLabel(status)}</option>)}
        </SelectField>
        <SelectField label="Filter task priority" value={query.priority ?? ""} onChange={(event) => filter({ priority: event.target.value ? taskPrioritySchema.parse(event.target.value) : undefined })}>
          <option value="">All priorities</option>{TASK_PRIORITIES.map((priority) => <option key={priority} value={priority}>{displayLabel(priority)}</option>)}
        </SelectField>
        <SelectField label="Filter task assignee" value={query.assigneeId ?? ""} onChange={(event) => filter({ assigneeId: event.target.value || undefined })}>
          <option value="">All assignees</option><option value="unassigned">Unassigned</option>{userId && <option value={userId}>Assigned to me</option>}
          {project.currentData?.members.filter(({ user }) => user.id !== userId).map(({ user }) => <option key={user.id} value={user.id}>{user.name}</option>)}
        </SelectField>
        <SelectField label="Sort tasks by" value={query.sortBy} onChange={(event) => filter({ sortBy: event.target.value })}>
          <option value="updatedAt">Last updated</option><option value="createdAt">Created date</option><option value="title">Title</option><option value="deadline">Deadline</option><option value="priority">Priority</option>
        </SelectField>
        <SelectField label="Task sort order" value={query.sortOrder} onChange={(event) => filter({ sortOrder: event.target.value === "asc" ? "asc" : "desc" })}>
          <option value="desc">Descending</option><option value="asc">Ascending</option>
        </SelectField>
      </div>
      <div className="flex items-center gap-2"><input type="checkbox" id="task-overdue" checked={Boolean(query.overdue)} onChange={(event) => filter({ overdue: event.target.checked || undefined })} className="size-4 accent-primary" /><Label htmlFor="task-overdue">Overdue tasks only</Label></div>
      </fieldset>
    </form>
    {options.error && <div className="mb-4"><ResourceError error={options.error} retry={options.refetch} title="Unable to load project filters" /></div>}
    {project.error && <div className="mb-4"><ResourceError error={project.error} retry={project.refetch} title="Unable to load assignee filters" /></div>}
    {view === "board" ? <KanbanBoard query={{ projectId: scope, q: query.q, status: query.status, priority: query.priority, assigneeId: query.assigneeId, overdue: query.overdue, sortBy: query.sortBy, sortOrder: query.sortOrder }}
      moving={moving} editing={editor !== null} error={moveError} onCreate={(status) => setEditor({ task: null, status })} onEdit={(task) => setEditor({ task })} onMove={moveTask} /> : <>
    {isFetching && currentData && <p role="status" className="mb-3 text-xs text-muted-foreground">Refreshing tasks...</p>}
    {error ? <ResourceError error={error} retry={refetch} title="Unable to load tasks" /> : !currentData ? <ResourceLoading label="tasks" /> :
      currentData.data.length === 0 ? <ResourceEmpty title={filtered ? "No matching tasks" : "No tasks yet"} description={filtered ? "Try another search or reset your filters." : query.page > 1 ? "There are no results on this page. Return to the first page." : "Create a task in a project to start tracking work."}>
        {filtered ? <Button variant="outline" onClick={reset}>Clear filters</Button> : query.page > 1 ? <Button onClick={() => filter({})}>First page</Button> : <Button onClick={() => setEditor({ task: null })}>Create your first task</Button>}
      </ResourceEmpty> :
      <div className="grid gap-4 sm:grid-cols-2">
        {currentData.data.map((task) => <article key={task.id} className="flex min-w-0 flex-col rounded-xl border bg-card p-5">
          <Link href={`/tasks/${task.id}`} className="break-words text-base font-semibold hover:underline">{task.title}</Link>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="rounded-md border px-2 py-1 text-[11px] text-muted-foreground">{displayLabel(task.status)}</span>
            <span className={`rounded-md border px-2 py-1 text-[11px] ${task.priority === "URGENT" ? "border-destructive/30 text-destructive" : "text-muted-foreground"}`}>{displayLabel(task.priority)} priority</span>
          </div>
          <p className="mt-3 line-clamp-3 break-words text-sm leading-6 text-muted-foreground">{task.description || "No description provided."}</p>
          <dl className="my-5 grid gap-2 text-xs text-muted-foreground">
            <div className="flex flex-wrap gap-2"><dt>Project:</dt><dd className="min-w-0 break-words"><Link href={`/projects/${task.projectId}`} className="hover:underline">{task.project.name}</Link></dd></div>
            <div className="flex flex-wrap gap-2"><dt>Assignee:</dt><dd className="break-words">{task.assignee?.name ?? "Unassigned"}</dd></div>
            <div className="flex flex-wrap gap-2"><dt>Deadline:</dt><dd>{displayDate(task.deadline)}</dd></div>
          </dl>
          <div className="mt-auto border-t pt-4"><TaskActions task={task} onEdit={() => setEditor({ task })} onDeleted={() => filter({})} /></div>
        </article>)}
      </div>}
    {currentData && !error && <Pagination meta={currentData.meta} busy={isFetching} onPage={(page) => setQuery((current) => ({ ...current, page }))} onPageSize={(pageSize) => filter({ pageSize })} />}
    </>}
    {editor && <TaskEditor task={editor.task} initialStatus={editor.status} fixedProjectId={view === "board" ? scope : projectId} onClose={() => setEditor(null)} onSaved={(task) => { setEditor(null); if (!editor.task && view === "list") router.push(`/tasks/${task.id}`); }} />}
  </section>;
}
