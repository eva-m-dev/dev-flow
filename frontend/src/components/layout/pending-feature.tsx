import Link from "next/link";
import { ArrowLeft, Construction } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PendingFeature({ title, description, phase }: { title: string; description: string; phase: number }) {
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
      <div className="mt-10 flex min-h-72 flex-col items-center justify-center rounded-xl border border-dashed px-6 py-12 text-center">
        <div className="mb-5 rounded-xl border bg-muted/50 p-3"><Construction aria-hidden="true" className="size-6 text-muted-foreground" /></div>
        <h2 className="text-base font-medium">Coming in Phase {phase}</h2>
        <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">This feature is pending. Your account and navigation are live, but this milestone does not yet load or manage this data.</p>
        <Button asChild variant="outline" className="mt-6"><Link href="/dashboard"><ArrowLeft aria-hidden="true" />Back to overview</Link></Button>
      </div>
    </section>
  );
}
