"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ResourceError, ResourceLoading } from "@/components/resources/resource-states";
import { displayDate, displayLabel } from "@/lib/resource-validation";
import { useMemberProfileQuery } from "@/services/api";

export function MemberProfileView({ projectId, memberId }: { projectId: string; memberId: string }) {
  const { currentData: member, error, refetch } = useMemberProfileQuery({ projectId, memberId });
  return <section className="max-w-2xl space-y-6">
    <Link href={`/projects/${encodeURIComponent(projectId)}`} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft aria-hidden="true" className="size-4" />Back to project</Link>
    {error ? <ResourceError error={error} retry={refetch} title="Member unavailable" /> : !member ? <ResourceLoading label="member profile" /> :
      <div className="space-y-5 rounded-xl border p-6">
        <div><p className="text-sm text-muted-foreground">Project member</p><h1 className="mt-1 break-words text-3xl font-semibold">{member.user.name}</h1></div>
        <dl className="grid gap-5 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Email</dt><dd className="mt-1 break-all">{member.user.email}</dd></div>
          <div><dt className="text-muted-foreground">Project role</dt><dd className="mt-1">{displayLabel(member.role)}</dd></div>
          <div><dt className="text-muted-foreground">Joined project</dt><dd className="mt-1">{displayDate(member.createdAt)}</dd></div>
        </dl>
      </div>}
  </section>;
}
