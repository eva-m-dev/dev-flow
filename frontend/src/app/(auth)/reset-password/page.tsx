import Link from "next/link";
import { NewPasswordForm } from "@/components/auth/password-recovery-form";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) {
    return <div><h1 className="text-2xl font-semibold">Invalid reset link</h1><p className="mt-3 text-sm text-muted-foreground">Request a new link to reset your password.</p><Link href="/forgot-password" className="mt-6 inline-block text-sm underline">Request a new reset link</Link></div>;
  }
  return <NewPasswordForm token={token} />;
}
