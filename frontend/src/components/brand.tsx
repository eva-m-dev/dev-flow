import Link from "next/link";
import { cn } from "@/lib/utils";

export function Brand({ compact = false, href = "/" }: { compact?: boolean; href?: string }) {
  return (
    <Link href={href} aria-label="DevFlow home" className={cn("inline-flex items-center gap-3 font-semibold tracking-tight", compact && "justify-center")}>
      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary font-mono text-sm text-primary-foreground">df</span>
      {!compact && <span>DevFlow</span>}
    </Link>
  );
}
