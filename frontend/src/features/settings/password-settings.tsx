"use client";

import { FormField } from "@/components/auth/form-field";
import { Button } from "@/components/ui/button";
import { useChangePassword } from "@/hooks/use-change-password";

export function PasswordSettings() {
  const { form, submit, error } = useChangePassword();
  return <form onSubmit={submit} noValidate className="space-y-4 rounded-xl border p-5">
    <div><h2 className="font-semibold">Change password</h2><p className="mt-1 text-sm text-muted-foreground">For security, changing your password signs out all sessions, including this one.</p></div>
    <fieldset disabled={form.formState.isSubmitting} className="space-y-4">
      <FormField label="Current password" type="password" autoComplete="current-password" registration={form.register("currentPassword")} error={form.formState.errors.currentPassword?.message} />
      <FormField label="New password" type="password" autoComplete="new-password" registration={form.register("newPassword")} error={form.formState.errors.newPassword?.message} hint="At least 12 characters, up to 72 UTF-8 bytes." />
      <FormField label="Confirm new password" type="password" autoComplete="new-password" registration={form.register("confirmNewPassword")} error={form.formState.errors.confirmNewPassword?.message} />
    </fieldset>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? "Updating..." : "Change password"}</Button>
  </form>;
}
