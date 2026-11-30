"use client";

import { useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Download, FileText, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";
import { attachFiles } from "@/components/assets/documents";
import { useAuth } from "@/components/providers/providers";

const ACCEPT = ".pdf,.jpg,.jpeg,.png,.xlsx,.docx";
const size = (n: number) => (n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/**
 * Supporting documents for any record (photos, reports, letters…), filed under `ownerType`
 * (the record's table, e.g. "assets.disposal"). The server decides who may see and add them.
 */
export function AttachmentsPanel({ ownerType, ownerId, canAttach, title = "Supporting documents", hint, className }: {
  ownerType: string;
  ownerId: string;
  canAttach: boolean;
  title?: string;
  hint?: string;
  className?: string;
}) {
  const qc = useQueryClient();
  const ref = useRef<HTMLInputElement>(null);
  const key = ["attachments", ownerType, ownerId];
  const list = useQuery({ queryKey: key, queryFn: () => api.get<any[]>("/attachments", { ownerType, ownerId }), retry: false });
  const attached = (list.data ?? []).filter((a) => !a.voided_at);
  const add = useMutation({
    mutationFn: async (files: File[]) => {
      const failed = await attachFiles(ownerType, ownerId, { supporting: files });
      if (failed.length) throw new Error(`Could not attach ${failed.join(", ")}. Check it is a PDF, photo, Word or Excel file under the size limit, and that the record can still take documents.`);
    },
    onSuccess: (_d, files) => { toast.success(files.length === 1 ? "Document attached" : `${files.length} documents attached`); qc.invalidateQueries({ queryKey: key }); },
    onError: (e) => { toast.error(errorMessage(e)); qc.invalidateQueries({ queryKey: key }); },
  });

  return (
    <section className={className ?? "mt-6 rounded-xl border bg-card p-5"} aria-label={title}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Paperclip className="size-4" aria-hidden /> {title}</h3>
        {canAttach && (
          <>
            <input ref={ref} type="file" accept={ACCEPT} multiple className="hidden" aria-label={`Choose files for ${title.toLowerCase()}`}
              onChange={(e) => { const files = [...(e.target.files ?? [])]; if (files.length) add.mutate(files); e.target.value = ""; }} />
            <Button type="button" size="sm" variant="outline" disabled={add.isPending} onClick={() => ref.current?.click()}>
              <Paperclip className="size-3.5" /> {add.isPending ? "Uploading…" : "Attach"}
            </Button>
          </>
        )}
      </div>
      {hint && <p className="mb-2 text-xs text-muted-foreground">{hint}</p>}
      {list.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {list.isError && <p className="text-sm text-muted-foreground">You cannot see the documents on this record.</p>}
      {list.isSuccess && attached.length === 0 && <p className="text-sm text-muted-foreground">No documents attached.</p>}
      {attached.length > 0 && (
        <ul className="divide-y text-sm">
          {attached.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2 py-2">
              <span className="flex min-w-0 items-center gap-2">
                <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="truncate">{a.original_name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{size(a.size_bytes)}{a.uploaded_by_name ? ` · ${a.uploaded_by_name}` : ""}</span>
              </span>
              <a href={`/api/v1/files/${a.file_id}/download`} target="_blank" rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 text-xs text-primary hover:underline" aria-label={`Download ${a.original_name}`}>
                <Download className="size-3.5" aria-hidden /> Download
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * The panel inside a record dialog or page: offers "Attach" to people with any of `attach`
 * permissions, while `editable` (e.g. a draft). The server checks again.
 */
export function RecordAttachments({ ownerType, ownerId, attach, editable = true, hint, className = "mt-6 border-t pt-4" }: {
  ownerType: string; ownerId: string; attach: string[]; editable?: boolean; hint?: string; className?: string;
}) {
  const { can } = useAuth();
  return (
    <AttachmentsPanel ownerType={ownerType} ownerId={ownerId} hint={hint}
      canAttach={editable && attach.some((p) => can(p))} className={className} />
  );
}

/**
 * Choose files while filling in a form; nothing is uploaded until the form is saved
 * (then call `attachFiles(ownerType, newId, { supporting: files })`). On a phone the
 * camera button opens the camera directly, for inspection photos.
 */
export function AttachmentPicker({ files, onChange, label = "Supporting documents", hint = "Optional. Photos, PDF, Word or Excel.", camera = false }: {
  files: File[];
  onChange: (files: File[]) => void;
  label?: string;
  hint?: string;
  camera?: boolean;
}) {
  const pick = useRef<HTMLInputElement>(null);
  const shoot = useRef<HTMLInputElement>(null);
  const take = (e: React.ChangeEvent<HTMLInputElement>) => { const picked = [...(e.target.files ?? [])]; if (picked.length) onChange([...files, ...picked]); e.target.value = ""; };
  return (
    <div className="rounded-lg border p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium">{label}</div>
          {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
        </div>
        <div className="flex shrink-0 gap-2">
          <input ref={pick} type="file" accept={ACCEPT} multiple className="hidden" aria-label={label} onChange={take} />
          {camera && <input ref={shoot} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Take a photo" onChange={take} />}
          {camera && (
            <Button type="button" size="sm" variant="outline" onClick={() => shoot.current?.click()}>
              <Camera className="size-3.5" /> Photo
            </Button>
          )}
          <Button type="button" size="sm" variant="outline" onClick={() => pick.current?.click()}>
            <Paperclip className="size-3.5" /> Choose files
          </Button>
        </div>
      </div>
      {files.length > 0 && (
        <ul className="mt-2 grid gap-1">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-2 rounded bg-muted/50 px-2 py-1 text-xs">
              <span className="flex min-w-0 items-center gap-1.5"><FileText className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{f.name}</span><span className="shrink-0 text-muted-foreground">{size(f.size)}</span></span>
              <button type="button" aria-label={`Remove ${f.name}`} className="shrink-0 rounded p-1 hover:bg-muted" onClick={() => onChange(files.filter((_, j) => j !== i))}><X className="size-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Attach the files chosen on a form to the record it created, and say how it went.
 * Never throws: the record is already saved, so an upload failure must not reach the
 * form's error banner (the user would think the form failed and save it twice).
 */
export async function attachAfterCreate(ownerType: string, ownerId: string, files: File[], saved: string): Promise<void> {
  if (!files.length) { toast.success(saved); return; }
  let failed: string[];
  try {
    failed = await attachFiles(ownerType, ownerId, { supporting: files });
  } catch {
    failed = files.map((f) => f.name);
  }
  if (failed.length) toast.warning(`${saved} ${failed.length === files.length ? "The documents" : `${failed.length} of the documents`} could not be uploaded; attach them again from the record.`);
  else toast.success(`${saved} ${files.length === 1 ? "1 document attached." : `${files.length} documents attached.`}`);
}
