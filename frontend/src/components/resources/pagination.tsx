import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SelectField } from "./resource-fields";
import type { Page } from "@/types/resources";

export function Pagination({ meta, busy, onPage, onPageSize }: {
  meta: Page<unknown>["meta"]; busy: boolean; onPage: (page: number) => void; onPageSize: (size: number) => void;
}) {
  return <nav aria-label="Pagination" className="mt-6 flex flex-wrap items-end justify-between gap-4">
    <div className="flex flex-wrap items-end gap-4">
      <div className="w-28"><SelectField label="Per page" value={meta.pageSize} onChange={(event) => onPageSize(Number(event.target.value))} disabled={busy}>
        {[12, 24, 48].map((size) => <option key={size} value={size}>{size}</option>)}
      </SelectField></div>
      <p className="pb-3 text-xs text-muted-foreground">{meta.total} {meta.total === 1 ? "result" : "results"}</p>
    </div>
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" aria-label="Previous page" disabled={busy || meta.page <= 1} onClick={() => onPage(meta.page - 1)}><ChevronLeft /></Button>
      <span className="px-1 text-xs">Page {meta.page} of {Math.max(1, meta.totalPages)}</span>
      <Button variant="outline" size="icon" aria-label="Next page" disabled={busy || meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}><ChevronRight /></Button>
    </div>
  </nav>;
}
