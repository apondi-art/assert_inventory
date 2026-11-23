"use client";

import { use, useRef, useState } from "react";
import { ArrowLeft, Send, Undo2, Paperclip, ExternalLink, Info } from "lucide-react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ClassFieldsView } from "@/components/assets/class-fields";
import { api, errorMessage } from "@/lib/api";
import { ASSET_CLASS_LABEL } from "@/lib/asset-classes";

const fmt = (v: unknown) => (v == null || v === "" ? "—" : String(v));
const money = (v: unknown) =>
  v == null ? "—" : Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-2 border-b py-2 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}


function pageTitle(r: any) {
  if (r.doc_no) return r.doc_no;
  const base = r.doc_type ?? "REG";
  if (r.state === "posted") return `${base} – Posted`;
  if (r.state === "submitted" || r.state === "in_approval") return `${base} – Pending approval`;
  if (r.state === "returned") return `${base} – Returned`;
  return "Draft registration";
}

export default function RegistrationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const [dialog, setDialog] = useState<null | "submit" | "withdraw">(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const q = useQuery({
    queryKey: ["registration", id],
    queryFn: () => api.get<any>(`/assets/registrations/${id}`),
  });

  const attachmentsQ = useQuery({
    queryKey: ["attachments", "registration", id],
    queryFn: () => api.get<any[]>(`/attachments`, { ownerType: "registration", ownerId: id }),
  });

  const submit = useMutation({
    mutationFn: () => api.post<any>(`/workflow/documents/REG/${id}/submit`, {}, { idempotent: true }),
    onSuccess: () => {
      toast.success("Submitted for approval");
      qc.invalidateQueries({ queryKey: ["registration", id] });
      qc.invalidateQueries({ queryKey: ["registrations"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const withdraw = useMutation({
    mutationFn: () => api.post<any>(`/workflow/documents/REG/${id}/withdraw`, { kind: "recall" }),
    onSuccess: () => {
      toast.success("Recalled to draft");
      qc.invalidateQueries({ queryKey: ["registration", id] });
      qc.invalidateQueries({ queryKey: ["registrations"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const uploadAttachment = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      const uploaded = await api.upload<{ id: string }>("/files", form);
      await api.post("/attachments", {
        ownerType: "registration", ownerId: id,
        docType: "supporting", fileId: uploaded.id,
      });
    },
    onSuccess: () => {
      toast.success("Document attached");
      qc.invalidateQueries({ queryKey: ["attachments", "registration", id] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (q.isLoading) return <Skeleton className="h-96 rounded-xl" />;
  const r = q.data;
  if (!r) return <p className="text-sm text-destructive">{errorMessage(q.error)}</p>;

  const canSubmit = r.state === "draft" || r.state === "returned";
  const canWithdraw = r.state === "submitted" || r.state === "in_approval";
  const isEditable = r.state === "draft" || r.state === "returned";
  const isPending = r.state === "submitted" || r.state === "in_approval";

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/registrations" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Registrations
        </Link>
      </div>

      <PageHeader
        title={pageTitle(r)}
        description={r.description}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={r.state} />
            {canSubmit && (
              <Button onClick={() => setDialog("submit")}>
                <Send className="size-4" /> Submit for approval
              </Button>
            )}
            {canWithdraw && (
              <Button variant="outline" onClick={() => setDialog("withdraw")}>
                <Undo2 className="size-4" /> Recall
              </Button>
            )}
          </div>
        }
      />

      {/* Status info banner */}
      {isPending && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-400">
          <Info className="mt-0.5 size-4 shrink-0" />
          <span>
            {r.state === "submitted"
              ? "Submitted for departmental approval — waiting for your accounting officer to review."
              : "Being reviewed by the Asset Management Unit — awaiting final validation and posting."}
            {r.workflow_instance_id && (
              <> <Link href={`/approvals/${r.workflow_instance_id}`} className="underline underline-offset-2">Track approval →</Link></>
            )}
          </span>
        </div>
      )}

      {/* Asset link when posted */}
      {r.state === "posted" && r.asset_id && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-400">
          <ExternalLink className="size-4 shrink-0" />
          <span>
            Asset registered successfully.{" "}
            <Link href={`/registers/assets/${r.asset_id}`} className="underline underline-offset-2">
              View asset record →
            </Link>
          </span>
        </div>
      )}

      <div className="mt-4 grid gap-6 sm:grid-cols-2">
        <div className="rounded-xl border bg-card p-5">
          <h3 className="mb-3 text-sm font-semibold">Identification</h3>
          <Row label="Document type" value={r.doc_type} />
          <Row label="Asset class" value={ASSET_CLASS_LABEL[r.class_code] ?? r.class_code} />
          <Row label="Description" value={fmt(r.description)} />
          {r.serial_no && <Row label="Serial no." value={r.serial_no} />}
          {r.make && <Row label="Make" value={r.make} />}
          {r.model && <Row label="Model" value={r.model} />}
          {r.year_of_purchase && <Row label="Year of purchase" value={String(r.year_of_purchase)} />}
        </div>

        <div className="rounded-xl border bg-card p-5">
          <h3 className="mb-3 text-sm font-semibold">Acquisition</h3>
          <Row label="Cost (KES)" value={`KES ${money(r.acquisition_cost)}`} />
          <Row label="Date acquired" value={fmt(r.acquisition_date)} />
          <Row label="Department" value={fmt(r.owner_unit_name ?? r.owner_unit_id)} />
          <Row label="Notes" value={fmt(r.notes)} />
        </div>
      </div>

      <ClassFieldsView classCode={r.class_code} attrs={r.attrs} className="mt-6 rounded-xl border bg-card p-5" />

      {/* Attachments */}
      <div className="mt-6 rounded-xl border bg-card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Supporting documents</h3>
          {isEditable && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.xlsx,.docx"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadAttachment.mutate(file);
                  e.target.value = "";
                }}
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => fileRef.current?.click()}
                disabled={uploadAttachment.isPending}
              >
                <Paperclip className="size-3.5" />
                {uploadAttachment.isPending ? "Uploading…" : "Attach document"}
              </Button>
            </>
          )}
        </div>

        {attachmentsQ.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!attachmentsQ.isLoading && (!attachmentsQ.data || attachmentsQ.data.length === 0) && (
          <p className="text-sm text-muted-foreground">
            {isEditable ? "No documents attached. Attach LPO, invoice, or other supporting documents before submitting." : "No documents attached."}
          </p>
        )}
        {attachmentsQ.data && attachmentsQ.data.length > 0 && (
          <ul className="divide-y text-sm">
            {attachmentsQ.data.map((att: any) => (
              <li key={att.id} className="flex items-center justify-between py-2">
                <span className="text-muted-foreground">{att.file_name ?? att.doc_type}</span>
                <a
                  href={`/api/v1/files/${att.file_id}/download`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-primary hover:underline"
                >
                  Download
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      {r.workflow_instance_id && !isPending && (
        <div className="mt-4">
          <Link href={`/approvals/${r.workflow_instance_id}`} className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
            View approval history →
          </Link>
        </div>
      )}

      <ConfirmDialog
        open={dialog === "submit"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Submit for approval?"
        description="This will send the registration to your department approver. You can recall it before the first approval if needed."
        confirmLabel="Submit"
        onConfirm={async () => { await submit.mutateAsync(); setDialog(null); }}
      />
      <ConfirmDialog
        open={dialog === "withdraw"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Recall this registration?"
        description="It will return to draft and can be edited and resubmitted."
        confirmLabel="Recall"
        onConfirm={async () => { await withdraw.mutateAsync(); setDialog(null); }}
      />
    </>
  );
}
