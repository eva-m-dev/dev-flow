"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ResourceError, ResourceLoading } from "@/components/resources/resource-states";
import { useDashboardAnalyticsQuery } from "@/services/api";

export function CompletionChart() {
  const { currentData, error, isFetching, refetch } = useDashboardAnalyticsQuery(undefined, { pollingInterval: 60_000 });
  return <section className="min-w-0 space-y-4 rounded-xl border p-5">
    <div><h2 className="font-semibold">Task completion</h2><p className="mt-1 text-xs leading-5 text-muted-foreground">Last 30 UTC days. Only currently completed tasks are counted; reopening removes a task from its completion day.</p></div>
    {isFetching && currentData && <p role="status" className="text-xs text-muted-foreground">Refreshing chart...</p>}
    {error ? <ResourceError title="Unable to load completion chart" error={error} retry={refetch} /> : !currentData ? <ResourceLoading label="completion chart" /> : <>
      <div aria-hidden="true" className="h-60 min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={currentData} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey="date" tickFormatter={(value: string) => value.slice(5)} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} interval={6} tickLine={false} axisLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
        <Tooltip /><Bar dataKey="completed" name="Completed tasks" fill="var(--foreground)" radius={[3, 3, 0, 0]} />
      </BarChart></ResponsiveContainer></div>
      <details className="text-sm"><summary className="cursor-pointer">View chart data as a table</summary><div className="mt-3 max-h-60 overflow-auto"><table className="w-full text-left text-xs"><caption className="sr-only">Currently completed tasks by UTC day</caption><thead><tr><th className="py-2">Date (UTC)</th><th>Completed tasks</th></tr></thead><tbody>{currentData.map((point) => <tr key={point.date}><td className="py-1">{point.date}</td><td>{point.completed}</td></tr>)}</tbody></table></div></details>
    </>}
  </section>;
}
