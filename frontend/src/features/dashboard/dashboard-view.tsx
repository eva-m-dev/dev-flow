"use client";

import Link from "next/link";
import { ResourceError, ResourceLoading } from "@/components/resources/resource-states";
import { displayDate, displayLabel } from "@/lib/resource-validation";
import { useDashboardOverviewQuery } from "@/services/api";
import { useAppSelector } from "@/store/hooks";
import { CompletionChart } from "./completion-chart";

export function DashboardView() {
  const user = useAppSelector((state) => state.profile.user);
  const { currentData, error, isFetching, refetch } = useDashboardOverviewQuery(undefined, { pollingInterval: 60_000 });
  return <section className="space-y-6">
    <div><p className="mb-2 font-mono text-xs uppercase tracking-widest text-muted-foreground">Your workspace</p><h1 className="text-3xl font-semibold tracking-tight">Welcome{user ? `, ${user.name.split(" ")[0]}` : ""}.</h1><p className="mt-2 text-sm text-muted-foreground">A live overview of projects you belong to.</p></div>
    {isFetching && currentData && <p role="status" className="text-xs text-muted-foreground">Refreshing overview...</p>}
    {error ? <ResourceError title="Unable to load dashboard" error={error} retry={refetch} /> : !currentData ? <ResourceLoading label="dashboard" /> : <>
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {([["Total projects", currentData.totals.totalProjects], ["Active projects", currentData.totals.activeProjects], ["Open tasks", currentData.totals.openTasks], ["Completed tasks", currentData.totals.completedTasks], ["Overdue tasks", currentData.totals.overdueTasks]] as const).map(([label, count]) => <div key={label} className="rounded-xl border bg-card p-4"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-2 text-2xl font-semibold tabular-nums">{count}</dd></div>)}
      </dl>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <CompletionChart />
        <section className="space-y-4 rounded-xl border p-5"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Project progress</h2><Link href="/projects" className="text-xs underline">All projects</Link></div>
          <p className="text-xs text-muted-foreground">Up to six recently updated projects. Progress is completed tasks divided by all tasks.</p>
          {currentData.projects.length === 0 ? <p className="text-sm text-muted-foreground">No projects yet. Create a project to start tracking progress.</p> : <ul className="space-y-4">{currentData.projects.map((project) => {
            const percent = project.totalTasks ? Math.round(project.completedTasks / project.totalTasks * 100) : 0;
            return <li key={project.id}><div className="flex flex-wrap justify-between gap-2 text-sm"><Link className="break-words font-medium hover:underline" href={`/projects/${project.id}`}>{project.name}</Link><span className="text-xs text-muted-foreground">{project.completedTasks}/{project.totalTasks} tasks · {percent}%</span></div><div role="progressbar" aria-label={`${project.name} progress`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-foreground" style={{ width: `${percent}%` }} /></div></li>;
          })}</ul>}
        </section>
        <section className="space-y-4 rounded-xl border p-5"><h2 className="font-semibold">Upcoming deadlines</h2><p className="text-xs text-muted-foreground">Open tasks and unfinished projects due in the next seven days, up to six.</p>
          {currentData.upcoming.length === 0 ? <p className="text-sm text-muted-foreground">No upcoming deadlines.</p> : <ul className="space-y-3">{currentData.upcoming.map((item) => <li key={`${item.kind}-${item.id}`} className="flex flex-wrap justify-between gap-2 text-sm"><div><Link href={`/${item.kind === "task" ? "tasks" : "projects"}/${item.id}`} className="font-medium hover:underline">{item.title}</Link><p className="mt-1 text-xs text-muted-foreground">{item.kind === "task" ? item.project.name : "Project deadline"}</p></div><span className="text-xs text-muted-foreground">{displayDate(item.deadline)}</span></li>)}</ul>}
        </section>
        <section className="space-y-4 rounded-xl border p-5"><h2 className="font-semibold">Recent activity</h2>
          {currentData.activity.length === 0 ? <p className="text-sm text-muted-foreground">No activity yet.</p> : <ul className="space-y-3">{currentData.activity.map((item) => <li key={item.id} className="text-sm"><span className="font-medium">{item.actor?.name ?? "Former member"}</span>{" "}{displayLabel(item.action).toLowerCase()} in <Link className="hover:underline" href={`/projects/${item.project.id}`}>{item.project.name}</Link><span className="ml-2 text-xs text-muted-foreground">{displayDate(item.createdAt)}</span></li>)}</ul>}
        </section>
      </div>
    </>}
  </section>;
}
