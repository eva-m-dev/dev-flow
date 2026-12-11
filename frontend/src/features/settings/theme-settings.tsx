"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { themeUpdated } from "@/features/profile/profile-slice";
import { useUpdateThemeMutation } from "@/services/api";
import { errorMessage } from "@/services/auth-api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import type { User } from "@/types/auth";

function ThemeForm({ user }: { user: User }) {
  const dispatch = useAppDispatch();
  const [selected, setSelected] = useState(user.theme);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [update, { isLoading }] = useUpdateThemeMutation();
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(undefined);
    setSaved(false);
    try {
      const updated = await update(selected).unwrap();
      dispatch(themeUpdated(updated));
      setSaved(true);
      toast.success("Theme preference saved.");
    } catch (failure) { setError(errorMessage(failure)); }
  }
  return <form onSubmit={submit} className="space-y-4 rounded-xl border p-5">
    <div><h2 className="font-semibold">Appearance</h2><p className="mt-1 text-sm text-muted-foreground">Your theme is saved to your account and follows you across devices.</p></div>
    <fieldset disabled={isLoading} className="space-y-3">
      <legend className="mb-2 text-sm font-medium">Theme</legend>
      {(["SYSTEM", "LIGHT", "DARK"] as const).map((theme) => <label key={theme} className="flex items-center gap-3 text-sm">
        <input type="radio" name="theme" value={theme} checked={selected === theme} onChange={() => { setSelected(theme); setSaved(false); }} className="size-4 accent-primary" />
        {theme === "SYSTEM" ? "System preference" : theme === "LIGHT" ? "Light" : "Dark"}
      </label>)}
    </fieldset>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {saved && <p role="status" className="text-sm text-muted-foreground">Theme preference saved.</p>}
    <Button type="submit" disabled={isLoading || selected === user.theme}>{isLoading ? "Saving..." : "Save appearance"}</Button>
  </form>;
}

export function ThemeSettings() {
  const user = useAppSelector((state) => state.profile.user);
  return user && <ThemeForm key={user.id} user={user} />;
}
