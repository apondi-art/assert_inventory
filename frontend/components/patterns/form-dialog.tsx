"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError, errorMessage } from "@/lib/api";

/**
 * A dialog with a form: submits, shows the API error inline, closes on success.
 *
 * Every form dialog is the same width (42rem) so they feel alike: roomy enough
 * for a two-column form on a tablet or desktop, and full width less a 1rem
 * gutter on a phone, where the fields stack. The dialog is a column capped at the
 * viewport height: header and buttons keep their size and only the body scrolls,
 * so nothing depends on a fixed height budget.
 */
export function FormDialog({
  open, onOpenChange, title, description, submitLabel = "Save", onSubmit, children, disabled,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  submitLabel?: string;
  onSubmit: () => Promise<unknown>;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setError(""); }}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-2xl">
        <form
          className="flex min-h-0 flex-1 flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await onSubmit();
              onOpenChange(false);
            } catch (err) {
              if (err instanceof ApiError && err.code === "STEP_UP_CANCELLED") return;
              setError(err instanceof ApiError && err.errors[0] ? `${err.message} — ${err.errors[0].message}` : errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <DialogHeader className="shrink-0">
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-0.5 py-0.5">{children}</div>
          {error && <p role="alert" className="rounded-md border border-destructive/30 bg-danger-soft px-3 py-2 text-sm text-danger-soft-foreground">{error}</p>}
          <DialogFooter className="shrink-0">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={busy || disabled}>{busy ? "Saving…" : submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
