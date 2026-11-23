"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export interface RecordField {
  label: string;
  value: React.ReactNode;
  /** Long text: takes the full width. */
  wide?: boolean;
}

/**
 * Every field of a record in full, with its actions in the footer. Same width as the form dialogs.
 * Lists open this from a row so nothing is lost to the table's ellipsis.
 */
export function RecordDialog({ open, onOpenChange, title, description, status, fields, footer, children }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  status?: React.ReactNode;
  fields: RecordField[];
  /** Action buttons, left of Close. */
  footer?: React.ReactNode;
  /** Extra content under the fields (lines, documents…). */
  children?: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-2xl">
        <DialogHeader className="shrink-0">
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle>{title}</DialogTitle>
            {status}
          </div>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-0.5 py-0.5">
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {fields.map((f) => (
              <div key={f.label} className={f.wide ? "sm:col-span-2" : undefined}>
                <dt className="text-xs text-muted-foreground">{f.label}</dt>
                <dd className="mt-0.5 whitespace-pre-wrap break-words text-sm">{f.value === null || f.value === undefined || f.value === "" ? "—" : f.value}</dd>
              </div>
            ))}
          </dl>
          {children}
        </div>
        <DialogFooter className="shrink-0 flex-wrap">
          {footer}
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
