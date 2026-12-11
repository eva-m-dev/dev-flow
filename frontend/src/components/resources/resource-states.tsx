import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/services/auth-api";

export function ResourceLoading({ label }: { label: string }) {
  return <div role="status" aria-label={`Loading ${label}`} className="grid gap-4 sm:grid-cols-2">
    {[0, 1, 2, 3].map((id) => <div key={id} className="space-y-4 rounded-xl border p-5"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-4 w-1/3" /><Skeleton className="h-16 w-full" /></div>)}
    <span className="sr-only">Loading {label}...</span>
  </div>;
}

export function ResourceError({ error, retry, title = "Unable to load data" }: { error: unknown; retry: () => void; title?: string }) {
  return <div role="alert" className="space-y-3 rounded-xl border border-destructive/30 p-5">
    <h2 className="font-medium">{title}</h2><p className="text-sm text-muted-foreground">{errorMessage(error)}</p>
    <Button variant="outline" onClick={retry}>Try again</Button>
  </div>;
}

export function ResourceEmpty({ title, description, children }: { title: string; description: string; children?: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed px-5 py-12 text-center">
    <h2 className="font-medium">{title}</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">{description}</p>
    {children && <div className="mt-5 flex justify-center">{children}</div>}
  </div>;
}
