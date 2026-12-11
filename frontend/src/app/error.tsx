"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ApplicationError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("Application request failed", error); }, [error]);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4 px-6">
      <h1 className="text-2xl font-semibold">Unable to load your workspace</h1>
      <p role="alert" className="text-sm leading-6 text-muted-foreground">DevFlow could not complete this request. Check your connection and try again.</p>
      <Button onClick={reset}>Try again</Button>
      <Button asChild variant="outline"><Link href="/login">Return to sign in</Link></Button>
    </main>
  );
}
