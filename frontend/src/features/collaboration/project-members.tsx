"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { displayLabel } from "@/lib/resource-validation";
import { errorMessage } from "@/services/auth-api";
import { useChangeMemberRoleMutation, useInviteMemberMutation, useRemoveMemberMutation } from "@/services/api";
import type { ProjectDetail } from "@/types/resources";

export function ProjectMembers({ project }: { project: ProjectDetail }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"MEMBER" | "ADMIN">("MEMBER");
  const [error, setError] = useState<string>();
  const [invite, inviteState] = useInviteMemberMutation();
  const [changeRole, roleState] = useChangeMemberRoleMutation();
  const [remove, removeState] = useRemoveMemberMutation();
  const owner = project.currentRole === "OWNER";
  const manager = owner || project.currentRole === "ADMIN";
  const busy = inviteState.isLoading || roleState.isLoading || removeState.isLoading;
  async function sendInvitation(event: React.FormEvent) {
    event.preventDefault();
    setError(undefined);
    try {
      await invite({ projectId: project.id, email: email.trim(), role }).unwrap();
      setEmail("");
      toast.success("Invitation sent.");
    } catch (failure) { setError(errorMessage(failure)); }
  }
  async function updateRole(memberId: string, next: "ADMIN" | "MEMBER") {
    setError(undefined);
    try { await changeRole({ projectId: project.id, memberId, role: next }).unwrap(); toast.success("Role updated."); }
    catch (failure) { setError(errorMessage(failure)); }
  }
  async function removeMember(memberId: string, name: string) {
    if (!window.confirm(`Remove ${name} from this project? Their task assignments will be cleared.`)) return;
    setError(undefined);
    try { await remove({ projectId: project.id, memberId }).unwrap(); toast.success("Member removed."); }
    catch (failure) { setError(errorMessage(failure)); }
  }
  return <section className="space-y-4 rounded-xl border p-5" aria-labelledby="members-heading">
    <h2 id="members-heading" className="text-sm font-semibold">Project members ({project.members.length})</h2>
    <ul className="grid gap-4 sm:grid-cols-2">{project.members.map(({ id, role: memberRole, user }) => <li key={id} className="min-w-0 rounded-lg border p-3">
      <p className="break-words text-sm font-medium"><Link href={`/projects/${encodeURIComponent(project.id)}/members/${encodeURIComponent(id)}`} className="underline underline-offset-2">{user.name}</Link> <span className="ml-1 text-xs font-normal text-muted-foreground">{displayLabel(memberRole)}</span></p>
      <p className="mt-1 break-all text-xs text-muted-foreground">{user.email}</p>
      {memberRole !== "OWNER" && <div className="mt-3 flex flex-wrap gap-2">
        {owner && <Button variant="outline" size="sm" disabled={busy} onClick={() => updateRole(id, memberRole === "ADMIN" ? "MEMBER" : "ADMIN")}>{memberRole === "ADMIN" ? "Make member" : "Make admin"}</Button>}
        {(owner || (manager && memberRole === "MEMBER")) && <Button variant="outline" size="sm" disabled={busy} onClick={() => removeMember(id, user.name)}>Remove</Button>}
      </div>}
    </li>)}</ul>
    {manager && <form onSubmit={sendInvitation} className="flex flex-wrap items-end gap-2">
      <label className="min-w-48 flex-1 text-xs font-medium">Invite by email<Input type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2" /></label>
      {owner && <label className="text-xs font-medium">Role<select aria-label="Invitation role" className="mt-2 block h-9 rounded-md border bg-background px-2 text-sm" value={role} onChange={(event) => setRole(event.target.value === "ADMIN" ? "ADMIN" : "MEMBER")}><option value="MEMBER">Member</option><option value="ADMIN">Admin</option></select></label>}
      <Button type="submit" disabled={busy}>{inviteState.isLoading ? "Sending..." : "Send invitation"}</Button>
    </form>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}
