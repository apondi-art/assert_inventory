"use client";

import { useQuery } from "@tanstack/react-query";
import { FileUp, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SimpleSelect } from "@/components/ui/simple-select";
import { EmptyState } from "@/components/patterns/empty-state";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { api, downloadFrom, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useAuth } from "@/components/providers/providers";
import { cn } from "@/lib/utils";

export default function ImportsPage() {
  const { can } = useAuth();
  const router = useRouter();
  const batches = useQuery({ queryKey: ["imports"], queryFn: () => api.get<any[]>("/imports") });
  const regs = useQuery({ queryKey: ["import-registers"], queryFn: () => api.get<any[]>("/imports/registers"), enabled: can("imports.batch.create") });
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState("all_or_nothing");
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tpl, setTpl] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function upload() {
    setBusy(true);
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append("files", f));
      fd.append("commitMode", mode);
      const r = await api.upload<{ id: string }>("/imports", fd);
      router.push(`/admin/imports/${r.id}`);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  }
  return (
    <>
      <PageHeader title="Imports" description="Load the County's existing registers: one sheet, a whole workbook, several files or a ZIP. Everything is checked first and nothing bypasses approval." />
      {can("imports.batch.create") && (
        <section className="mb-6 rounded-xl border bg-card p-5">
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); setFiles([...files, ...Array.from(e.dataTransfer.files)]); }}
            className={cn("grid place-items-center rounded-lg border-2 border-dashed px-4 py-10 text-center transition-colors", drag ? "border-primary bg-accent" : "border-input")}
          >
            <div className="mb-2 grid size-11 place-items-center rounded-full bg-muted text-muted-foreground"><FileUp className="size-5" aria-hidden /></div>
            <p className="font-medium">Drop Excel, CSV or ZIP files here</p>
            <p className="mt-1 text-sm text-muted-foreground">.xlsx, .csv, .tsv or .zip · up to 50 MB each · no macro-enabled or password-protected files</p>
            <Button type="button" variant="outline" className="mt-3" onClick={() => input.current?.click()}>Choose files</Button>
            <input ref={input} type="file" multiple hidden accept=".xlsx,.csv,.tsv,.zip,.txt" onChange={(e) => setFiles([...files, ...Array.from(e.target.files ?? [])])} />
          </div>
          {files.length > 0 && (
            <div className="mt-4 grid gap-3">
              <ul className="grid gap-1 text-sm">{files.map((f, i) => <li key={i} className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-1.5"><span className="truncate">{f.name}</span><button className="text-xs text-muted-foreground hover:text-destructive" onClick={() => setFiles(files.filter((_, j) => j !== i))}>Remove</button></li>)}</ul>
              <div className="flex flex-wrap items-center gap-3">
                {can("imports.batch.validate_post") && <SimpleSelect className="w-60" value={mode} onChange={setMode} options={[{ value: "all_or_nothing", label: "Save all together (recommended)" }, { value: "per_sheet", label: "Save clean sheets as they pass" }]} />}
                <Button onClick={upload} disabled={busy}><Upload className="size-4" /> {busy ? "Reading files…" : "Upload and read"}</Button>
              </div>
            </div>
          )}
          {regs.data && regs.data.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-2 border-t pt-4 text-sm">
              <span className="text-muted-foreground">Need a template?</span>
              <SimpleSelect className="w-56" value={tpl} onChange={setTpl} placeholder="Choose a register" options={regs.data.map((r) => ({ value: r.register, label: r.label }))} />
              <Button variant="outline" size="sm" disabled={!tpl} onClick={() => downloadFrom(`/imports/templates/${tpl}`, { fallbackName: `${tpl}-template.xlsx` }).catch((e) => toast.error(errorMessage(e)))}>Download template</Button>
            </div>
          )}
        </section>
      )}
      {batches.data?.length === 0 && <EmptyState title="No imports yet" />}
      <ul className="grid gap-2">
        {batches.data?.map((b) => (
          <li key={b.id}>
            <Link href={`/admin/imports/${b.id}`} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3 transition-shadow hover:shadow-md">
              <div className="min-w-0 flex-1"><p className="font-medium">{b.batch_no}</p><p className="text-sm text-muted-foreground">{b.user_name} · {formatDateTime(b.created_at)}{b.summary?.error != null ? ` · ${b.summary.valid ?? 0} valid, ${b.summary.error} errors` : ""}</p></div>
              <StatusBadge status={b.status} />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
