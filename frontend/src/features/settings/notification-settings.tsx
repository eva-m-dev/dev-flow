"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ResourceError, ResourceLoading } from "@/components/resources/resource-states";
import { errorMessage } from "@/services/auth-api";
import { useNotificationPreferencesQuery, useUpdateNotificationPreferencesMutation } from "@/services/api";

function NotificationForm({ enabled }: { enabled: boolean }) {
  const [selected, setSelected] = useState(enabled);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [update, { isLoading }] = useUpdateNotificationPreferencesMutation();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(undefined);
    setSaved(false);
    try {
      await update({ taskAssignmentNotifications: selected }).unwrap();
      setSaved(true);
      toast.success("Notification preference saved.");
    } catch (failure) { setError(errorMessage(failure)); }
  }

  return <form onSubmit={submit} className="space-y-4 rounded-xl border p-5">
    <div><h2 className="font-semibold">Notifications</h2><p className="mt-1 text-sm text-muted-foreground">Choose whether to receive in-app notifications for future task assignments. Invitations and essential emails are unaffected.</p></div>
    <label className="flex items-center gap-3 text-sm">
      <input type="checkbox" className="size-4 accent-primary" checked={selected} disabled={isLoading} onChange={(event) => { setSelected(event.target.checked); setSaved(false); }} />
      Task assignment notifications
    </label>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {saved && <p role="status" className="text-sm text-muted-foreground">Notification preference saved.</p>}
    <Button type="submit" disabled={isLoading || selected === enabled}>{isLoading ? "Saving..." : "Save notifications"}</Button>
  </form>;
}

export function NotificationSettings() {
  const { currentData, error, refetch } = useNotificationPreferencesQuery(undefined, { refetchOnMountOrArgChange: true });
  if (error) return <ResourceError title="Notification settings unavailable" error={error} retry={refetch} />;
  if (!currentData) return <ResourceLoading label="notification settings" />;
  return <NotificationForm enabled={currentData.taskAssignmentNotifications} />;
}
