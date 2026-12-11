"use client";

import { FormField } from "@/components/auth/form-field";
import { Button } from "@/components/ui/button";
import { useProfileSettings } from "@/hooks/use-profile-settings";
import { useAppSelector } from "@/store/hooks";
import type { User } from "@/types/auth";

function ProfileForm({ user }: { user: User }) {
  const { form, submit, error, saved, clearSaved } = useProfileSettings(user);
  return <form onSubmit={submit} onChange={clearSaved} noValidate className="space-y-4 rounded-xl border p-5">
    <div><h2 className="font-semibold">Profile</h2><p className="mt-1 text-sm text-muted-foreground">Update the name and avatar shown in your workspace.</p></div>
    <p className="text-sm text-muted-foreground">Email: {user.email}</p>
    <fieldset disabled={form.formState.isSubmitting} className="space-y-4">
      <FormField label="Full name" autoComplete="name" registration={form.register("name")} error={form.formState.errors.name?.message} />
      <FormField label="Avatar URL" type="url" placeholder="https://example.com/avatar.png" registration={form.register("avatarUrl")} error={form.formState.errors.avatarUrl?.message} hint="Optional HTTPS image URL. The image provider can see your IP address." />
    </fieldset>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {saved && <p role="status" className="text-sm text-muted-foreground">Profile saved.</p>}
    <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty}>{form.formState.isSubmitting ? "Saving..." : "Save profile"}</Button>
  </form>;
}

export function ProfileSettings() {
  const user = useAppSelector((state) => state.profile.user);
  return user && <ProfileForm key={user.id} user={user} />;
}
