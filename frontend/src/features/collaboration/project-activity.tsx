"use client";

import { ResourceError, ResourceLoading } from "@/components/resources/resource-states";
import { displayDate, displayLabel } from "@/lib/resource-validation";
import { useProjectActivityQuery } from "@/services/api";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function ProjectActivity({ projectId }: { projectId: string }) {
  const [page, setPage] = useState(1);
  const { currentData, error, refetch } = useProjectActivityQuery({ id: projectId, page });
  return <section className="space-y-4 rounded-xl border p-5">
    <h2 className="text-sm font-semibold">Recent activity</h2>
    {error ? <ResourceError error={error} retry={refetch} /> : !currentData ? <ResourceLoading label="activity" /> : currentData.items.length === 0 ? <p className="text-sm text-muted-foreground">No activity yet.</p> :
      <ul className="space-y-3">{currentData.items.map((item) => <li key={item.id} className="text-sm"><span className="font-medium">{item.actor?.name ?? "Former member"}</span>{" "}{displayLabel(item.action).toLowerCase()}{typeof item.metadata.taskTitle === "string" ? `: ${item.metadata.taskTitle}` : ""}{typeof item.metadata.memberName === "string" ? `: ${item.metadata.memberName}` : ""}<span className="ml-2 text-xs text-muted-foreground">{displayDate(item.createdAt)}</span></li>)}</ul>}
    {currentData && currentData.meta.totalPages > 1 && <div className="flex items-center gap-3"><Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button><span className="text-xs">Page {page} of {currentData.meta.totalPages}</span><Button variant="outline" size="sm" disabled={page >= currentData.meta.totalPages} onClick={() => setPage(page + 1)}>Next</Button></div>}
  </section>;
}
