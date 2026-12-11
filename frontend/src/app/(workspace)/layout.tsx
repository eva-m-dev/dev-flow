import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { getCurrentUser } from "@/lib/server-auth";
import { safeDestination } from "@/lib/auth-validation";
import { StoreProvider } from "@/store/store-provider";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) {
    const path = safeDestination((await headers()).get("x-devflow-path"));
    redirect(`/session?next=${encodeURIComponent(path)}`);
  }
  return <StoreProvider key={user.id} initialUser={user}><AppShell user={user}>{children}</AppShell></StoreProvider>;
}
