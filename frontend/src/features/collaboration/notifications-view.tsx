"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ResourceError, ResourceLoading } from "@/components/resources/resource-states";
import { displayDate } from "@/lib/resource-validation";
import { errorMessage } from "@/services/auth-api";
import { useMarkNotificationReadMutation, useNotificationsQuery } from "@/services/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { filterChanged } from "./notification-slice";

export function NotificationsView() {
  const [page, setPage] = useState(1);
  const dispatch = useAppDispatch();
  const filter = useAppSelector((state) => state.notificationUi.filter);
  const { currentData, error, refetch } = useNotificationsQuery({ page, unreadOnly: filter === "unread" });
  const [markRead, { isLoading }] = useMarkNotificationReadMutation();
  const [failure, setFailure] = useState<string>();
  async function mark(id: string) {
    setFailure(undefined);
    try {
      await markRead(id).unwrap();
      if (filter === "unread" && currentData?.items.length === 1 && page > 1) setPage((current) => current === page ? current - 1 : current);
    } catch (reason) { setFailure(errorMessage(reason)); }
  }
  return <section className="space-y-5"><h1 className="text-3xl font-semibold">Notifications</h1>
    <label className="flex items-center gap-3 text-sm">Show
      <select aria-label="Notification filter" className="rounded-md border bg-background px-2 py-1" value={filter} onChange={(event) => { dispatch(filterChanged(event.target.value === "unread" ? "unread" : "all")); setPage(1); }}>
        <option value="all">All notifications</option><option value="unread">Unread only</option>
      </select>
    </label>
    {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
    {error ? <ResourceError error={error} retry={refetch} /> : !currentData ? <ResourceLoading label="notifications" /> : currentData.items.length === 0 ? <p className="rounded-xl border border-dashed p-8 text-sm text-muted-foreground">{filter === "unread" ? "No unread notifications." : "No notifications yet."}</p> :
      <ul className="space-y-3">{currentData.items.map((item) => <li key={item.id} className="space-y-2 rounded-xl border p-4">
        <div className="flex items-center justify-between gap-3"><h2 className="text-sm font-semibold">{item.title}{!item.readAt && <span className="ml-2 text-xs text-muted-foreground">Unread</span>}</h2><span className="text-xs text-muted-foreground">{displayDate(item.createdAt)}</span></div>
        <p className="text-sm text-muted-foreground">{item.message}</p>
        <div className="flex gap-3">{item.type === "TASK_ASSIGNED" && item.taskId && <Link className="text-sm underline" href={`/tasks/${item.taskId}`}>View task</Link>}
          {!item.readAt && <Button variant="outline" size="sm" disabled={isLoading} onClick={() => mark(item.id)}>Mark as read</Button>}</div>
      </li>)}</ul>}
    {currentData && (currentData.meta.totalPages > 1 || page > 1) && <div className="flex items-center gap-3"><Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button><span className="text-sm">{page > currentData.meta.totalPages ? `No results on page ${page}` : `Page ${page} of ${currentData.meta.totalPages}`}</span><Button variant="outline" disabled={page >= currentData.meta.totalPages} onClick={() => setPage(page + 1)}>Next</Button></div>}
  </section>;
}
