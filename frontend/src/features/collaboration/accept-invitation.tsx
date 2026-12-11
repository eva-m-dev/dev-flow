"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/services/auth-api";
import { useAcceptInvitationMutation } from "@/services/api";

export function AcceptInvitation({ token }: { token: string }) {
  const [accept, { isLoading }] = useAcceptInvitationMutation();
  const [projectId, setProjectId] = useState<string>();
  const [error, setError] = useState<string>();
  async function submit() {
    setError(undefined);
    try { const result = await accept(token).unwrap(); setProjectId(result.projectId); }
    catch (failure) { setError(errorMessage(failure)); }
  }
  return <section className="mx-auto max-w-lg space-y-4 rounded-xl border p-6">
    <h1 className="text-2xl font-semibold">Project invitation</h1>
    {projectId ? <><p className="text-sm">You joined the project.</p><Link className="text-sm underline" href={`/projects/${projectId}`}>Open project</Link></> : <>
      <p className="text-sm text-muted-foreground">Accept this invitation while signed in with the email address that received it.</p>
      {!/^[a-f0-9]{64}$/.test(token) ? <p role="alert" className="text-sm text-destructive">This invitation link is invalid.</p> : <Button onClick={submit} disabled={isLoading}>{isLoading ? "Accepting..." : "Accept invitation"}</Button>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </>}
  </section>;
}
