"use client";

import Link from "next/link";
import { useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "./form-field";
import type { AuthenticationMode } from "@/lib/auth-validation";
import { useAuthentication } from "@/hooks/use-authentication";

export function AuthenticationForm({ mode, next }: { mode: AuthenticationMode; next?: string }) {
  const { form, submit, error } = useAuthentication(mode, next);
  const [showPassword, setShowPassword] = useState(false);
  const register = mode === "register";
  const { errors, isSubmitting } = form.formState;
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{register ? "Create your account" : "Welcome back"}</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{register ? "Start with a secure account. Build your workflow from there." : "Sign in to your DevFlow workspace."}</p>
      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        <fieldset disabled={isSubmitting} className="space-y-5">
          {register && <FormField label="Full name" registration={form.register("name")} error={errors.name?.message} autoComplete="name" placeholder="Alex Morgan" />}
          <FormField label="Email address" registration={form.register("email")} error={errors.email?.message} type="email" autoComplete="email" placeholder="you@example.com" />
          <div className="space-y-2">
            <FormField label="Password" registration={form.register("password")} error={errors.password?.message}
              type={showPassword ? "text" : "password"} autoComplete={register ? "new-password" : "current-password"}
              hint={register ? "At least 12 characters, up to 72 UTF-8 bytes." : undefined} />
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowPassword(!showPassword)} aria-pressed={showPassword}>
              {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              {showPassword ? "Hide password" : "Show password"}
            </Button>
          </div>
          {register && <FormField label="Confirm password" registration={form.register("confirmPassword")} error={errors.confirmPassword?.message} type={showPassword ? "text" : "password"} autoComplete="new-password" />}
          {!register && <Link href="/forgot-password" className="inline-block text-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">Forgot your password?</Link>}
        </fieldset>
        {error && <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
        <Button type="submit" className="h-10 w-full" disabled={isSubmitting} aria-busy={isSubmitting}>
          {isSubmitting && <Loader2 aria-hidden="true" className="animate-spin" />}
          {isSubmitting ? (register ? "Creating account..." : "Signing in...") : (register ? "Create account" : "Sign in")}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {register ? "Already have an account?" : "New to DevFlow?"}{" "}
        <Link href={`${register ? "/login" : "/register"}${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-foreground underline-offset-4 hover:underline">{register ? "Sign in" : "Create an account"}</Link>
      </p>
    </div>
  );
}
