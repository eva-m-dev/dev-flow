import { AuthenticationForm } from "@/components/auth/authentication-form";
import { safeDestination } from "@/lib/auth-validation";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <AuthenticationForm mode="login" next={safeDestination(next)} />;
}
