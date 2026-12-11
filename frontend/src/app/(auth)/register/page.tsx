import { AuthenticationForm } from "@/components/auth/authentication-form";
import { safeDestination } from "@/lib/auth-validation";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <AuthenticationForm mode="register" next={safeDestination(next)} />;
}
