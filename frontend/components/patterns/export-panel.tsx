"use client";

import { CheckCircle2, Download, Hourglass, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Textarea } from "@/components/ui/textarea";
import { ChoiceGroup } from "@/components/patterns/choice-group";
import { FilePreview } from "@/components/patterns/file-preview";
import { api, errorMessage, newKey, request } from "@/lib/api";
import { formatMoney } from "@/lib/format";
import { FORMATS, NO_APPROVER, downloadRequest, type ExportFormat, type ExportPreview, type ExportRequest, type Orientation } from "@/lib/exports";
import type { QueryState } from "@/lib/types";
import { cn } from "@/lib/utils";

const pageIcon = (size: string) => <span aria-hidden className={cn("rounded-[2px] border-2 border-current", size)} />;
const PAGES: { value: Orientation; label: string; icon: React.ReactNode }[] = [
  { value: "portrait", label: "Portrait", icon: pageIcon("h-4 w-3") },
  { value: "landscape", label: "Landscape", icon: pageIcon("h-3 w-4") },
];

/** Preview what the file will hold, say why it is needed, and ask for it. Nothing downloads from here unasked. */
export function ExportPanel({ query, title, onClose }: { query: QueryState; title: string; onClose: () => void }) {
  const [format, setFormat] = useState<ExportFormat>("xlsx");
  const [purpose, setPurpose] = useState("");
  const [chosen, setChosen] = useState<Orientation | null>(null);
  const [departmentId, setDepartmentId] = useState("");
  const body = { query: { ...query, page: 1 }, format, ...(format === "pdf" && chosen && { orientation: chosen }), ...(departmentId && { departmentId }) };
  const asked = { ...body, purpose: purpose.trim() };
  // the same request sent twice (a time-out, then another click) is recognised by the server
  const signature = JSON.stringify(asked);
  const attempt = useMemo(() => ({ signature, key: newKey() }), [signature]);
  const preview = useQuery({
    queryKey: ["export-preview", body],
    queryFn: ({ signal }) => request<ExportPreview>("/reporting/export-requests/preview", { method: "POST", body, signal }),
    placeholderData: (p) => p,
    staleTime: 0,
  });
  const make = useMutation({
    mutationFn: () => api.post<ExportRequest>("/reporting/export-requests", asked, { idempotencyKey: attempt.key }),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const p = preview.data;
  const made = make.data;
  const orientation = chosen ?? p?.orientation;
  const ok = !!p && !preview.isFetching && !p.needsDepartment && purpose.trim().length >= 3;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-1.5rem)] flex-col gap-3 sm:max-w-6xl">
        <DialogHeader>
          <DialogTitle>{made ? "Request sent" : `Preview: ${title}`}</DialogTitle>
          <DialogDescription>
            {made ? "You can follow it under My downloads." : p ? `${p.total.toLocaleString("en-KE")} record${p.total === 1 ? "" : "s"} match your filters.` : "Loading what the file would contain…"}
          </DialogDescription>
        </DialogHeader>

        {made ? <Outcome made={made} onClose={onClose} /> : (
          <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_18rem]">
            <section aria-label="Preview" className="order-last grid min-w-0 content-start gap-2 lg:order-first">
              {preview.error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger-soft-foreground">{errorMessage(preview.error)}</p>}
              {/* while the next one loads, the old sample may be of another format */}
              {!preview.error && <FilePreview file={preview.isPlaceholderData ? undefined : p?.file} />}
              {p && (
                <p className="text-xs text-muted-foreground">
                  {p.total > p.shown ? `The preview shows the first ${p.shown} rows; the file has all ${p.total.toLocaleString("en-KE")}.` : "The preview shows every row."}
                  {p.columns.filter((c) => p.totals[c.key] !== undefined).map((c) => ` · Total ${c.label}: ${formatMoney(p.totals[c.key]!)}`).join("")}
                </p>
              )}
            </section>

            <form className="grid content-start gap-3" onSubmit={(e) => { e.preventDefault(); if (ok && !make.isPending) make.mutate(); }}>
              <ChoiceGroup legend="Format (the preview follows)" options={FORMATS} value={format} onChange={setFormat} />
              {format === "pdf" && (
                <div className="grid gap-1.5">
                  <ChoiceGroup legend="Page" value={orientation} onChange={setChosen} options={PAGES} />
                  {orientation === "portrait" && p?.defaultOrientation === "landscape" && <p className="text-xs text-muted-foreground">With this many columns, long values are cut short. Landscape fits more.</p>}
                </div>
              )}
              <div className="grid gap-1.5">
                <Label htmlFor="export-purpose">Why do you need it?</Label>
                <Textarea id="export-purpose" rows={3} maxLength={500} value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="e.g. Quarterly departmental review" />
              </div>
              {p && p.departments.length > 1 && (
                <div className="grid gap-1.5">
                  <Label htmlFor="export-department">Which department is it for?</Label>
                  <SimpleSelect id="export-department" value={departmentId} onChange={setDepartmentId} placeholder="Choose a department" options={p.departments.map((d) => ({ value: d.id, label: d.name }))} />
                </div>
              )}
              {p && (
                <div className={cn("flex gap-2.5 rounded-lg border px-3 py-2.5 text-sm", p.released ? "bg-success-soft text-success-soft-foreground" : "bg-warning-soft text-warning-soft-foreground")}>
                  {p.released ? <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> : <Hourglass className="mt-0.5 size-4 shrink-0" aria-hidden />}
                  {p.released ? <p>No approval needed: <strong>{p.released}</strong>.</p> : (
                    <div>
                      <p className="font-medium">Needs approval</p>
                      {p.needsDepartment ? <p>Choose a department to see who approves.</p> : <ol>{p.approval.map((s) => <li key={s.name}>{s.name}: {s.roles.join(" or ")}</li>)}</ol>}
                    </div>
                  )}
                </div>
              )}
              {p?.personalData && <p className="text-xs text-muted-foreground">This file will contain personal data.</p>}
              <Button type="submit" className="h-11" disabled={!ok || make.isPending}>{make.isPending ? "Preparing…" : "Request download"}</Button>
            </form>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Outcome({ made, onClose }: { made: ExportRequest; onClose: () => void }) {
  const ready = made.status === "ready";
  return (
    <div className="grid gap-4">
      <div className="flex gap-3 rounded-lg border p-4">
        {ready ? <CheckCircle2 className="size-5 shrink-0 text-primary" aria-hidden /> : <Hourglass className="size-5 shrink-0 text-primary" aria-hidden />}
        <p className="text-sm">
          {ready ? `Your file is ready (released by “${made.releasedBy}”).`
            : made.status === "preparing" ? "A large file is being prepared. You will be told when it moves on."
              : made.noApprover ? NO_APPROVER
              : `Waiting for: ${made.waitingOn ?? "an approver"}. You will be told when it is approved.`}
        </p>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Close</Button>
        <Button variant={ready ? "outline" : "default"} nativeButton={false} render={<Link href="/exports" />}>My downloads</Button>
        {ready && <Button onClick={() => downloadRequest(made).catch((e) => toast.error(errorMessage(e)))}><Download className="size-4" /> Download</Button>}
      </div>
    </div>
  );
}
