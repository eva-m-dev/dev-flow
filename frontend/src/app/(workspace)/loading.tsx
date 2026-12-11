import { Skeleton } from "@/components/ui/skeleton";

export default function WorkspaceLoading() {
  return <div role="status" aria-label="Loading workspace" className="space-y-6"><Skeleton className="h-8 w-2/3 max-w-sm" /><Skeleton className="h-4 w-3/4 max-w-md" /><Skeleton className="h-60 w-full" /></div>;
}
