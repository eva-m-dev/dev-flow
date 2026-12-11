"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/services/auth-api";

export function ConfirmDeletion({ name, description, busy, onConfirm }: {
  name: string; description: string; busy: boolean; onConfirm: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  async function confirm() {
    setError(undefined);
    try { await onConfirm(); setOpen(false); }
    catch (failure) { const message = errorMessage(failure); setError(message); toast.error(message); }
  }
  return <AlertDialog open={open} onOpenChange={(value) => { if (!busy) { setOpen(value); setError(undefined); } }}>
    <AlertDialogTrigger asChild><Button variant="outline" size="sm" disabled={busy} aria-label={`Delete ${name}`}>Delete</Button></AlertDialogTrigger>
    <AlertDialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
      <AlertDialogHeader><AlertDialogTitle className="break-words">Delete {name}?</AlertDialogTitle><AlertDialogDescription>{description} This cannot be undone.</AlertDialogDescription></AlertDialogHeader>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
        <AlertDialogAction variant="destructive" disabled={busy} aria-busy={busy} onClick={(event) => { event.preventDefault(); void confirm(); }}>{busy ? "Deleting..." : "Delete permanently"}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
