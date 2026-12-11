"use client";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSessionRecovery } from "@/hooks/use-session-recovery";

export function SessionRecovery({ next }: { next: string }) {
  const { error, retry } = useSessionRecovery(next);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-4 px-6">
      <h1 className="text-xl font-semibold">{error ? "Unable to restore your session" : "Restoring your workspace"}</h1>
      {error ? <><p role="alert" className="text-sm text-muted-foreground">{error}</p><Button onClick={retry}>Try again</Button></> : (
        <div role="status" aria-label="Restoring your session" className="space-y-3">
          <Skeleton className="h-5 w-3/4" /><Skeleton className="h-5 w-1/2" />
        </div>
      )}
    </main>
  );
}
