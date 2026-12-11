"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "./form-field";
import { useNewPassword, usePasswordRecovery } from "@/hooks/use-password-recovery";

export function PasswordRecoveryForm() {
  const { form, submit, error, message } = usePasswordRecovery();
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">Enter your email and we will send you a secure, single-use reset link.</p>
      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        <FormField label="Email address" type="email" autoComplete="email" registration={form.register("email")} error={form.formState.errors.email?.message} />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {message && <p role="status" className="rounded-lg border bg-muted/50 p-3 text-sm leading-6">{message}</p>}
        <Button type="submit" className="h-10 w-full" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden="true" />}
          {form.formState.isSubmitting ? "Sending link..." : "Send reset link"}
        </Button>
      </form>
      <Link href="/login" className="mt-6 inline-block text-sm text-muted-foreground underline-offset-4 hover:underline">Back to sign in</Link>
    </div>
  );
}

export function NewPasswordForm({ token }: { token: string }) {
  const { form, submit, error } = useNewPassword(token);
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">Updating your password will sign out all existing sessions.</p>
      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        <fieldset disabled={form.formState.isSubmitting} className="space-y-5">
          <FormField label="New password" type="password" autoComplete="new-password" registration={form.register("password")} error={form.formState.errors.password?.message} hint="At least 12 characters, up to 72 UTF-8 bytes." />
          <FormField label="Confirm password" type="password" autoComplete="new-password" registration={form.register("confirmPassword")} error={form.formState.errors.confirmPassword?.message} />
        </fieldset>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="h-10 w-full" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden="true" />}
          {form.formState.isSubmitting ? "Updating password..." : "Update password"}
        </Button>
      </form>
    </div>
  );
}
