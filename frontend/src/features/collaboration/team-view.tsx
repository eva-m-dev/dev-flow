"use client";

import Link from "next/link";
import { ResourceError, ResourceLoading } from "@/components/resources/resource-states";
import { useProjectOptionsQuery } from "@/services/api";

export function TeamView() {
  const { currentData, error, refetch } = useProjectOptionsQuery();
  return <section className="space-y-5"><h1 className="text-3xl font-semibold">Team</h1>
    <p className="text-sm text-muted-foreground">Team membership is managed per project. Choose a project to view members or send invitations.</p>
    {error ? <ResourceError error={error} retry={refetch} /> : !currentData ? <ResourceLoading label="projects" /> : currentData.length === 0 ? <p className="rounded-xl border border-dashed p-8 text-sm text-muted-foreground">Create a project to start collaborating.</p> :
      <ul className="grid gap-3 sm:grid-cols-2">{currentData.map((project) => <li key={project.id}><Link href={`/projects/${project.id}`} className="block rounded-xl border p-4 text-sm font-medium hover:bg-muted">{project.name}</Link></li>)}</ul>}
  </section>;
}
