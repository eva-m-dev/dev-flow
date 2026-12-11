import { SessionRecovery } from "@/components/auth/session-recovery";
import { safeDestination } from "@/lib/auth-validation";
import { StoreProvider } from "@/store/store-provider";

export default async function SessionPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <StoreProvider><SessionRecovery next={safeDestination(next)} /></StoreProvider>;
}
