"use client";

import { AlertCircle, ArrowLeft, CheckCircle2, Download, Play } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { FormDialog } from "@/components/patterns/form-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { api, downloadFrom, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";

interface Sheet { id: string; fileName: string; name: string; registerCode: string | null; suggestedRegister: string | null; headers: string[]; mapping: Record<string, string | null>; skipped: boolean; rowsRead: number; rowsValid: number; rowsWarning: number; rowsError: number; status: string }

const STEPS = ["Upload", "Map", "Check", "Save"];
const stepOf = (s: string) => (s === "uploaded" ? 0 : s === "mapped" ? 1 : s === "validated" ? 2 : 3);

export default function ImportBatchPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["import", id], queryFn: () => api.get<any>(`/imports/${id}`), refetchInterval: (s) => (["uploaded", "validating", "committing"].includes(s.state.data?.status) ? 2000 : false) });
  const regs = useQuery({ queryKey: ["import-registers"], queryFn: () => api.get<any[]>("/imports/registers") });
  const [mapSheet, setMapSheet] = useState<Sheet | null>(null);
  const [issuesFor, setIssuesFor] = useState<Sheet | null>(null);
  const [confirm, setConfirm] = useState<null | "commit" | "cancel">(null);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [reg, setReg] = useState("");
  const [skip, setSkip] = useState(false);
  const issues = useQuery({ queryKey: ["import-issues", issuesFor?.id], queryFn: () => api.get<any>(`/imports/${id}/sheets/${issuesFor!.id}/issues`, { pageSize: 100 }), enabled: !!issuesFor });
  const refresh = () => qc.invalidateQueries({ queryKey: ["import", id] });
  const dry = useMutation({ mutationFn: () => api.post<any>(`/imports/${id}/dry-run`, {}), onSuccess: (r) => { toast[r.error ? "warning" : "success"](r.error ? `${r.error} row(s) need fixing` : `All ${r.valid + r.warning} rows are valid`); refresh(); }, onError: (e) => toast.error(errorMessage(e)) });
  const b = q.data;
  if (q.isLoading) return <Skeleton className="h-96 rounded-xl" />;
  if (!b) return <p className="text-sm text-destructive">{errorMessage(q.error)}</p>;
  const sheets: Sheet[] = b.sheets;
  const step = stepOf(b.status);
  const totals = sheets.filter((s) => !s.skipped).reduce((a, s) => ({ read: a.read + s.rowsRead, valid: a.valid + s.rowsValid + s.rowsWarning, error: a.error + s.rowsError }), { read: 0, valid: 0, error: 0 });
  const regOpts = (regs.data ?? []).map((r) => ({ value: r.register, label: r.label }));
  const current = regs.data?.find((r) => r.register === reg);

  return (
    <>
      <Link href="/admin/imports" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Imports</Link>
      <PageHeader title={b.batchNo} description={`${sheets.length} sheet(s) · ${totals.read.toLocaleString("en-KE")} rows read`} actions={<StatusBadge status={b.status} />} />
      <ol className="mb-6 flex items-center gap-2 text-sm" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2" aria-current={i === step ? "step" : undefined}>
            <span className={`grid size-6 place-items-center rounded-full text-xs font-semibold ${i < step ? "bg-success text-white dark:text-black" : i === step ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{i < step ? "✓" : i + 1}</span>
            <span className={i === step ? "font-medium" : "text-muted-foreground"}>{s}</span>{i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-border" />}
          </li>
        ))}
      </ol>
      {b.summary?.readIssues?.length > 0 && <ul className="mb-4 grid gap-1 rounded-lg border border-destructive/30 bg-danger-soft p-3 text-sm text-danger-soft-foreground">{b.summary.readIssues.map((m: string) => <li key={m}>{m}</li>)}</ul>}

      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table>
          <TableHeader><TableRow><TableHead>Sheet</TableHead><TableHead>Register</TableHead><TableHead className="text-right">Rows</TableHead><TableHead className="text-right">Valid</TableHead><TableHead className="text-right">Errors</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {sheets.map((s) => (
              <TableRow key={s.id} className={s.skipped ? "opacity-50" : undefined}>
                <TableCell><p className="font-medium">{s.name.trim()}</p><p className="text-xs text-muted-foreground">{s.fileName}</p></TableCell>
                <TableCell>{s.registerCode ? <code className="text-xs">{s.registerCode}</code> : <span className="text-warning-soft-foreground">Choose…</span>}</TableCell>
                <TableCell className="tabular text-right">{s.rowsRead.toLocaleString("en-KE")}</TableCell>
                <TableCell className="tabular text-right">{(s.rowsValid + s.rowsWarning).toLocaleString("en-KE")}</TableCell>
                <TableCell className="tabular text-right">{s.rowsError ? <button className="inline-flex items-center gap-1 text-destructive underline-offset-4 hover:underline" onClick={() => setIssuesFor(s)}><AlertCircle className="size-3.5" aria-hidden />{s.rowsError}</button> : 0}</TableCell>
                <TableCell><StatusBadge status={s.skipped ? "cancelled" : s.status} label={s.skipped ? "Skipped" : undefined} /></TableCell>
                <TableCell className="text-right">{["mapped", "validated"].includes(b.status) && <Button size="sm" variant="outline" onClick={() => { setMapSheet(s); setMapping(s.mapping); setReg(s.registerCode ?? ""); setSkip(s.skipped); }}>Map columns</Button>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {["mapped", "validated"].includes(b.status) && <Button onClick={() => dry.mutate()} disabled={dry.isPending}><Play className="size-4" /> {dry.isPending ? "Checking…" : "Check every row (dry run)"}</Button>}
        {b.status === "validated" && totals.error === 0 && can("imports.batch.create") && <Button onClick={() => setConfirm("commit")}><CheckCircle2 className="size-4" /> Save as drafts</Button>}
        {b.status === "validated" && b.commitMode === "per_sheet" && totals.error > 0 && <Button variant="outline" onClick={() => setConfirm("commit")}>Save the clean sheets</Button>}
        {b.status === "validated" && totals.error > 0 && <Button variant="outline" onClick={() => downloadFrom(`/imports/${id}/error-report`, { fallbackName: "import-errors.xlsx" }).catch((e) => toast.error(errorMessage(e)))}><Download className="size-4" /> Error report (Excel)</Button>}
        {["mapped", "validated", "committed"].includes(b.status) && <Button variant="ghost" className="ml-auto text-destructive" onClick={() => setConfirm("cancel")}>Cancel batch</Button>}
      </div>
      {b.status === "validated" && totals.error > 0 && <p className="mt-3 text-sm text-muted-foreground">{totals.error} row(s) have errors. Download the error report, fix the rows in the file and upload it again — or fix the mapping and re-run the check.</p>}
      {b.status === "committed" && <p className="mt-3 text-sm text-success">Saved. The records are drafts and now follow their normal approval route.</p>}

      <FormDialog wide open={!!mapSheet} onOpenChange={(o) => !o && setMapSheet(null)} title={`Map “${mapSheet?.name.trim()}”`} description="Match each column of the file to a field. Unmatched columns are ignored." submitLabel="Save mapping"
        onSubmit={async () => { await api.patch(`/imports/${id}/sheets/${mapSheet!.id}`, { registerCode: reg || null, mapping, skipped: skip }); toast.success("Mapping saved — run the check again"); refresh(); }}>
        <div className="grid items-end gap-4 sm:grid-cols-[1fr_auto]">
          <div className="grid gap-1.5"><span className="text-sm font-medium">Register</span><SimpleSelect value={reg} onChange={async (v) => { setReg(v); const r = regs.data?.find((x) => x.register === v); const auto: Record<string, string | null> = {}; mapSheet?.headers.forEach((h) => { const n = h.toLowerCase().replace(/[^a-z0-9]/g, ""); auto[h] = r?.columns.find((c: any) => c.label.toLowerCase().replace(/[^a-z0-9]/g, "") === n || c.key.replace(/_/g, "") === n)?.key ?? null; }); setMapping(auto); }} options={regOpts} placeholder="Which register is this?" /></div>
          <label className="flex items-center gap-2 pb-2 text-sm"><Switch checked={skip} onCheckedChange={setSkip} /> Skip this sheet</label>
        </div>
        {current && (
          <div className="grid max-h-80 gap-2 overflow-y-auto">
            {mapSheet?.headers.map((h) => (
              <div key={h} className="grid items-center gap-2 sm:grid-cols-2"><span className="truncate text-sm" title={h}>{h}</span>
                <SimpleSelect size="sm" value={mapping[h] ?? "__none"} onChange={(v) => setMapping({ ...mapping, [h]: v === "__none" ? null : v })} options={[{ value: "__none", label: "— ignore —" }, ...current.columns.map((c: any) => ({ value: c.key, label: `${c.label}${c.required ? " *" : ""}${c.computed ? " (calculated)" : ""}` }))]} /></div>
            ))}
          </div>
        )}
      </FormDialog>
      <FormDialog wide open={!!issuesFor} onOpenChange={(o) => !o && setIssuesFor(null)} title={`Problems in “${issuesFor?.name.trim()}”`} submitLabel="Close" onSubmit={async () => undefined}>
        <ul className="grid max-h-96 gap-1.5 overflow-y-auto text-sm">
          {issues.data?.data.map((i: any, k: number) => <li key={k} className="rounded-md bg-muted/50 px-3 py-1.5"><span className="font-medium">Row {i.row || "—"}{i.column ? `, ${i.column}` : ""}:</span> {i.message}</li>)}
          {issues.data?.total > 100 && <li className="px-3 text-muted-foreground">…and {issues.data.total - 100} more. Download the Excel error report for the full list.</li>}
        </ul>
      </FormDialog>
      <ConfirmDialog open={confirm === "commit"} onOpenChange={(o) => !o && setConfirm(null)} title="Save these rows as drafts?" description="They enter the normal approval route; nothing is posted yet. You can cancel the whole batch until it is approved." confirmLabel="Save" onConfirm={async () => { try { const r = await api.post<{ committed: number }>(`/imports/${id}/commit`, {}, { idempotent: true }); toast.success(`${r.committed} record(s) saved`); refresh(); } catch (e) { toast.error(errorMessage(e)); throw e; } }} />
      <ConfirmDialog open={confirm === "cancel"} onOpenChange={(o) => !o && setConfirm(null)} title="Cancel this batch?" description="Saved drafts are withdrawn too, as long as none has been approved." destructive confirmLabel="Cancel batch" onConfirm={async () => { try { await api.post(`/imports/${id}/cancel`); toast.success("Batch cancelled"); refresh(); } catch (e) { toast.error(errorMessage(e)); throw e; } }} />
    </>
  );
}
