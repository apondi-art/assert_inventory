"use client";

import { useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";
import { useClassFields, type ClassDocument } from "@/components/assets/class-fields";

const ACCEPT = ".pdf,.jpg,.jpeg,.png,.xlsx,.docx";
const SUPPORTING = "supporting";

const size = (n: number) => (n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export type PendingFiles = Record<string, File[]>;

/** Upload each chosen file and attach it to a record. Returns the names that failed. */
export async function attachFiles(ownerType: string, ownerId: string, files: PendingFiles): Promise<string[]> {
  const failed: string[] = [];
  for (const [docType, list] of Object.entries(files)) {
    for (const file of list) {
      try {
        const form = new FormData();
        form.append("file", file);
        const uploaded = await api.upload<{ id: string }>("/files", form);
        await api.post("/attachments", { ownerType, ownerId, docType, fileId: uploaded.id }, { idempotent: true });
      } catch {
        failed.push(file.name);
      }
    }
  }
  return failed;
}

/** One row per document the class expects, to choose files while filling in a form. Nothing is uploaded until the form is saved. */
export function DocumentSlotsInput({ slots, files, onChange }: {
  slots: ClassDocument[];
  files: PendingFiles;
  onChange: (next: PendingFiles) => void;
}) {
  if (!slots.length) return null;
  return (
    <div className="sm:col-span-2">
      <div className="border-t pt-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Documents</h3>
        <p className="mt-1 text-xs text-muted-foreground">Optional now; you can also attach them from the registration page. PDF, photo, Word or Excel.</p>
      </div>
      <ul className="mt-3 grid gap-3">
        {slots.map((s) => <Slot key={s.docType} slot={s} chosen={files[s.docType] ?? []} onChange={(list) => onChange({ ...files, [s.docType]: list })} />)}
      </ul>
    </div>
  );
}

function Slot({ slot, chosen, onChange }: { slot: ClassDocument; chosen: File[]; onChange: (l: File[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const multiple = slot.docType === SUPPORTING;
  return (
    <li className="rounded-lg border p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium">{slot.label}</div>
          {slot.hint && <div className="text-xs text-muted-foreground">{slot.hint}</div>}
        </div>
        <input ref={ref} type="file" accept={ACCEPT} multiple={multiple} className="hidden" aria-label={slot.label}
          onChange={(e) => {
            const picked = [...(e.target.files ?? [])];
            if (picked.length) onChange(multiple ? [...chosen, ...picked] : picked.slice(0, 1));
            e.target.value = "";
          }} />
        <Button type="button" size="sm" variant="outline" className="shrink-0" onClick={() => ref.current?.click()}>
          <Paperclip className="size-3.5" /> {chosen.length && !multiple ? "Replace" : "Choose file"}
        </Button>
      </div>
      {chosen.length > 0 && (
        <ul className="mt-2 grid gap-1">
          {chosen.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-2 rounded bg-muted/50 px-2 py-1 text-xs">
              <span className="flex min-w-0 items-center gap-1.5"><FileText className="size-3.5 shrink-0" /><span className="truncate">{f.name}</span><span className="shrink-0 text-muted-foreground">{size(f.size)}</span></span>
              <button type="button" aria-label={`Remove ${f.name}`} className="shrink-0 rounded p-1 hover:bg-muted" onClick={() => onChange(chosen.filter((_, j) => j !== i))}><X className="size-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** Documents on a saved registration or asset: what is attached, what the class still expects, and a way to add more. */
export function DocumentsPanel({ ownerType, ownerId, classCode, canAttach, className }: {
  ownerType: "registration" | "asset";
  ownerId: string;
  classCode: string;
  canAttach: boolean;
  className?: string;
}) {
  const qc = useQueryClient();
  const classFields = useClassFields();
  const slots = classFields.data?.[classCode]?.documents ?? [];
  const labelOf = (t: string) => slots.find((s) => s.docType === t)?.label ?? t.replace(/_/g, " ");
  const key = ["attachments", ownerType, ownerId];
  const list = useQuery({ queryKey: key, queryFn: () => api.get<any[]>("/attachments", { ownerType, ownerId }) });
  const attached = (list.data ?? []).filter((a) => !a.voided_at);

  const add = useMutation({
    mutationFn: async ({ docType, file }: { docType: string; file: File }) => {
      const failed = await attachFiles(ownerType, ownerId, { [docType]: [file] });
      if (failed.length) throw new Error(`Could not upload ${failed[0]}. Check it is a PDF, photo, Word or Excel file under the size limit.`);
    },
    onSuccess: () => { toast.success("Document attached"); qc.invalidateQueries({ queryKey: key }); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const pickRef = useRef<HTMLInputElement>(null);
  const pickFor = useRef<string>(SUPPORTING);

  return (
    <div className={className ?? "rounded-xl border bg-card p-5"}>
      <h3 className="mb-3 text-sm font-semibold">Documents</h3>
      <input ref={pickRef} type="file" accept={ACCEPT} className="hidden" aria-label="Choose a document"
        onChange={(e) => { const file = e.target.files?.[0]; if (file) add.mutate({ docType: pickFor.current, file }); e.target.value = ""; }} />
      <ul className="divide-y text-sm">
        {slots.map((s) => {
          const mine = attached.filter((a) => a.doc_type === s.docType);
          return (
            <li key={s.docType} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="font-medium">{s.label}</div>
                {mine.length === 0 && <div className="text-xs text-muted-foreground">{s.docType === SUPPORTING ? "None attached" : "Not attached yet"}</div>}
                {mine.map((a) => (
                  <div key={a.id} className="mt-1 flex items-center gap-2 text-xs">
                    <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate">{a.original_name}</span>
                    <span className="shrink-0 text-muted-foreground">{size(a.size_bytes)}</span>
                    <a href={`/api/v1/files/${a.file_id}/download`} target="_blank" rel="noopener noreferrer" aria-label={`Download ${a.original_name}`} className="shrink-0 text-primary hover:underline"><Download className="size-3.5" /></a>
                  </div>
                ))}
              </div>
              {canAttach && (
                <Button size="sm" variant="outline" className="shrink-0 self-start" disabled={add.isPending}
                  onClick={() => { pickFor.current = s.docType; pickRef.current?.click(); }}>
                  <Paperclip className="size-3.5" /> {mine.length && s.docType !== SUPPORTING ? "Replace" : "Attach"}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {attached.filter((a) => !slots.some((s) => s.docType === a.doc_type)).map((a) => (
        <div key={a.id} className="flex items-center gap-2 border-t py-2 text-xs">
          <FileText className="size-3.5 shrink-0 text-muted-foreground" /><span className="truncate">{labelOf(a.doc_type)}: {a.original_name}</span>
          <a href={`/api/v1/files/${a.file_id}/download`} target="_blank" rel="noopener noreferrer" className="shrink-0 text-primary hover:underline">Download</a>
        </div>
      ))}
    </div>
  );
}
