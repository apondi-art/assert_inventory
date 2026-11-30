"use client";

import { use, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, Send, Undo2, Info, CheckCircle2, Paperclip, PackageCheck } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";
import { SerialPicker } from "@/components/inventory/serials";
import { ApprovalStatus } from "@/components/workflow/approval-status";

interface ReqLine {
  id: string;
  variant_id: string;
  variant_code: string;
  variant_name: string;
  item_name: string;
  unit_of_measure: string;
  qty_requested: string;
  qty_issued: string;
  qty_balance: string;
  serial_tracked: boolean;
}

interface IssueRow {
  id: string;
  doc_no?: string;
  issued_on: string;
  state: string;
}

interface ReqDetail {
  id: string;
  doc_no?: string;
  store_id: string;
  store_name: string;
  dept_name?: string;
  purpose?: string;
  required_by?: string;
  notes?: string;
  state: string;
  workflow_instance_id?: string;
  lines: ReqLine[];
  issues: IssueRow[];
}

interface VariantOption {
  id: string;
  code: string;
  name: string;
  item_name: string;
  unit_of_measure: string;
  serial_tracked: boolean;
}

const EDITABLE = ["draft", "returned"];
const ISSUABLE = ["open", "partial"];

export default function RequisitionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const [openAddLine, setOpenAddLine] = useState(false);
  const [openIssue, setOpenIssue] = useState(false);
  const [lineForm, setLineForm] = useState({ variantId: "", qtyRequested: "" });
  const [variantSearch, setVariantSearch] = useState("");
  // issueQtys: map of requisitionLineId → qty to issue this time
  const [issueQtys, setIssueQtys] = useState<Record<string, string>>({});
  // issueSerials: map of requisitionLineId → serials handed over (serial-tracked items only)
  const [issueSerials, setIssueSerials] = useState<Record<string, string[]>>({});
  // issueCaptured: map of requisitionLineId → serials typed for units with none on record
  const [issueCaptured, setIssueCaptured] = useState<Record<string, string[]>>({});
  const [dialog, setDialog] = useState<null | "submit" | "recall">(null);

  const q = useQuery<ReqDetail>({
    queryKey: ["inventory-requisition", id],
    queryFn: () => api.get(`/inventory/requisitions/${id}`),
    staleTime: 15_000,
  });

  const attachmentsQ = useQuery({
    queryKey: ["attachments", "inventory.requisition", id],
    queryFn: () => api.get<any[]>("/attachments", { ownerType: "inventory.requisition", ownerId: id }),
  });

  const variantsQ = useQuery<VariantOption[]>({
    queryKey: ["grn-variant-search", variantSearch],
    queryFn: async () => {
      const items = await api.get<any[]>("/inventory/items");
      const results: VariantOption[] = [];
      for (const item of items) {
        const detail = await api.get<any>(`/inventory/items/${item.id}`);
        for (const v of detail.variants ?? []) {
          if (!variantSearch || v.name.toLowerCase().includes(variantSearch.toLowerCase()) || item.name.toLowerCase().includes(variantSearch.toLowerCase())) {
            results.push({ id: v.id, code: v.code, name: v.name, item_name: item.name, unit_of_measure: item.unit_of_measure, serial_tracked: !!v.serial_tracked });
          }
        }
      }
      return results.slice(0, 50);
    },
    staleTime: 60_000,
    enabled: openAddLine,
  });

  const submit = useMutation({
    mutationFn: () => api.post(`/workflow/documents/REQ/${id}/submit`, {}, { idempotent: true }),
    onSuccess: () => { toast.success("Submitted to Main County Storekeeper for review"); qc.invalidateQueries({ queryKey: ["inventory-requisition", id] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const recall = useMutation({
    mutationFn: () => api.post(`/workflow/documents/REQ/${id}/withdraw`, { kind: "recall" }),
    onSuccess: () => { toast.success("Recalled to draft"); qc.invalidateQueries({ queryKey: ["inventory-requisition", id] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const uploadAttachment = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      const uploaded = await api.upload<{ id: string }>("/files", form);
      await api.post("/attachments", { ownerType: "inventory.requisition", ownerId: id, docType: "supporting", fileId: uploaded.id });
    },
    onSuccess: () => { toast.success("Document attached"); qc.invalidateQueries({ queryKey: ["attachments", "inventory.requisition", id] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const req = q.data;
  const canCreate = can("inventory.requisition.create");
  const canIssue = can("inventory.issue.create");
  const isEditable = req && EDITABLE.includes(req.state);
  const isIssuable = req && ISSUABLE.includes(req.state);
  const canSubmit = isEditable && canCreate && (req?.lines.length ?? 0) > 0;
  const canRecall = req && ["submitted", "in_approval"].includes(req.state) && canCreate;
  const isPending = req && ["submitted", "in_approval"].includes(req.state);

  // build issue lines from non-zero issue qty entries
  const issueLines = req?.lines
    .filter((l) => Number(issueQtys[l.id] ?? 0) > 0)
    .map((l) => ({
      requisitionLineId: l.id, variantId: l.variant_id, qtyIssued: Number(issueQtys[l.id]),
      ...(l.serial_tracked && { serialNos: issueSerials[l.id] ?? [], capturedSerialNos: issueCaptured[l.id] ?? [] }),
    })) ?? [];
  // Serial-tracked lines need whole units and at most one serial per unit. The server checks enough are named.
  const serialsReady = issueLines.every((l) => !("serialNos" in l)
    || (Number.isInteger(l.qtyIssued) && l.serialNos!.length + l.capturedSerialNos!.length <= l.qtyIssued));

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!req) return <div className="p-8 text-destructive">Requisition not found.</div>;

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/inventory/requisitions" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Requisitions
        </Link>
      </div>

      <PageHeader
        title={req.doc_no ?? "Draft Requisition"}
        description={[req.store_name, req.dept_name, req.purpose].filter(Boolean).join(" · ")}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={req.state} />
            {isEditable && canCreate && (
              <Button variant="outline" size="sm" onClick={() => { setLineForm({ variantId: "", qtyRequested: "" }); setVariantSearch(""); setOpenAddLine(true); }}>
                <Plus className="size-4" /> Add item
              </Button>
            )}
            {canSubmit && (
              <Button onClick={() => setDialog("submit")}>
                <Send className="size-4" /> Submit
              </Button>
            )}
            {canRecall && (
              <Button variant="outline" onClick={() => setDialog("recall")}>
                <Undo2 className="size-4" /> Recall
              </Button>
            )}
            {isIssuable && canIssue && (
              <Button onClick={() => { setIssueQtys({}); setIssueSerials({}); setIssueCaptured({}); setOpenIssue(true); }}>
                <PackageCheck className="size-4" /> Issue stock
              </Button>
            )}
          </div>
        }
      />

      {/* Pending banner */}
      {isPending && <ApprovalStatus instanceId={req.workflow_instance_id} fallback="Waiting for the Main County Storekeeper to review and approve." />}

      {/* Fulfilled banner */}
      {req.state === "fulfilled" && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-green-500/30 bg-green-50 px-4 py-3 text-sm text-green-700">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> All items fully issued. Requisition complete.
        </div>
      )}

      {/* Partial banner */}
      {req.state === "partial" && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          <Info className="mt-0.5 size-4 shrink-0" /> Partially fulfilled — some items are still outstanding. Main County Storekeeper can issue the remainder when stock is available.
        </div>
      )}

      {/* Header metadata */}
      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div><div className="text-xs text-muted-foreground">Store</div><div className="font-medium">{req.store_name}</div></div>
        <div><div className="text-xs text-muted-foreground">Department</div><div>{req.dept_name ?? "—"}</div></div>
        {req.required_by && (
          <div>
            <div className="text-xs text-muted-foreground">Required by</div>
            <div>{new Date(req.required_by).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" })}</div>
          </div>
        )}
        {req.purpose && <div className="col-span-2 sm:col-span-4"><div className="text-xs text-muted-foreground">Purpose</div><div>{req.purpose}</div></div>}
      </div>

      {/* Lines table */}
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Items requested</h2>

      <ResponsiveTable
        rows={req.lines}
        rowKey={(r) => r.id}
        columns={[
          { key: "item_name", label: "Item" },
          { key: "variant_name", label: "Variant" },
          { key: "unit_of_measure", label: "Unit" },
          { key: "qty_requested", label: "Requested", align: "right", render: (r) => Number(r.qty_requested).toLocaleString() },
          {
            key: "qty_issued",
            label: "Issued so far",
            align: "right",
            render: (r) => (
              <span className={Number(r.qty_issued) > 0 ? "text-green-700 font-medium" : "text-muted-foreground"}>
                {Number(r.qty_issued).toLocaleString()}
              </span>
            ),
          },
          {
            key: "qty_balance",
            label: "Still outstanding",
            align: "right",
            render: (r) => (
              <span className={Number(r.qty_balance) > 0 ? "font-medium text-amber-700" : "text-muted-foreground"}>
                {Number(r.qty_balance).toLocaleString()}
              </span>
            ),
          },
        ]}
        actions={isEditable && canCreate
          ? (r) => (
            <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive"
              onClick={async () => {
                await api.del(`/inventory/requisitions/${id}/lines/${r.id}`);
                toast.success("Line removed.");
                qc.invalidateQueries({ queryKey: ["inventory-requisition", id] });
              }}>
              Remove
            </Button>
          )
          : undefined}
        empty={isEditable ? "No items yet. Click 'Add item' to list what you need." : "No items."}
      />

      {/* Issue history */}
      {req.issues.length > 0 && (
        <div className="mt-6">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Issue notes</h2>
          <div className="rounded-lg border divide-y text-sm">
            {req.issues.map((iss) => (
              <div key={iss.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <span className="font-mono font-medium">{iss.doc_no ?? "—"}</span>
                  <span className="ml-3 text-muted-foreground">
                    {new Date(iss.issued_on).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" })}
                  </span>
                </div>
                <StatusBadge status={iss.state} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Attachments */}
      <div className="mt-8 rounded-xl border bg-card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold flex items-center gap-2"><Paperclip className="size-4" /> Supporting documents</h3>
          {isEditable && canCreate && (
            <>
              <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.xlsx,.docx" className="hidden"
                onChange={(e) => { const file = e.target.files?.[0]; if (file) uploadAttachment.mutate(file); e.target.value = ""; }} />
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploadAttachment.isPending}>
                <Paperclip className="size-3.5" /> {uploadAttachment.isPending ? "Uploading…" : "Attach"}
              </Button>
            </>
          )}
        </div>
        {!attachmentsQ.data?.length
          ? <p className="text-sm text-muted-foreground">No documents attached.</p>
          : (
            <ul className="divide-y text-sm">
              {attachmentsQ.data.map((att: any) => (
                <li key={att.id} className="flex items-center justify-between py-2">
                  <span>{att.original_name ?? att.doc_type}</span>
                  <a href={`/api/v1/files/${att.file_id}/download`} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline">Download</a>
                </li>
              ))}
            </ul>
          )}
      </div>

      {/* Dialogs */}
      <ConfirmDialog
        open={dialog === "submit"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Submit requisition"
        description="This sends the requisition to Main County Storekeeper for review. Make sure all items and quantities are correct."
        confirmLabel="Submit"
        onConfirm={() => { submit.mutate(); setDialog(null); return Promise.resolve(); }}
      />
      <ConfirmDialog
        open={dialog === "recall"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Recall requisition"
        description="This returns the requisition to draft so you can make changes."
        confirmLabel="Recall"
        onConfirm={() => { recall.mutate(); setDialog(null); return Promise.resolve(); }}
      />

      {/* Add line dialog */}
      <FormDialog
        open={openAddLine}
        onOpenChange={setOpenAddLine}
        title="Add item to requisition"
        description="Select the variant you need and enter how many."
        submitLabel="Add item"
        disabled={!lineForm.variantId || Number(lineForm.qtyRequested) <= 0}
        onSubmit={async () => {
          await api.post(`/inventory/requisitions/${id}/lines`, {
            variantId: lineForm.variantId,
            qtyRequested: Number(lineForm.qtyRequested),
          });
          toast.success("Item added.");
          qc.invalidateQueries({ queryKey: ["inventory-requisition", id] });
        }}
      >
        <Field label="Search item or variant" htmlFor="rl-search">
          <Input id="rl-search" placeholder="Type to filter…" value={variantSearch} onChange={(e) => setVariantSearch(e.target.value)} />
        </Field>
        <Field label="Variant" htmlFor="rl-variant" required>
          <select id="rl-variant" value={lineForm.variantId} onChange={(e) => setLineForm({ ...lineForm, variantId: e.target.value })}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm">
            <option value="">Choose a variant…</option>
            {variantsQ.isLoading && <option disabled>Loading…</option>}
            {(variantsQ.data ?? []).map((v) => (
              <option key={v.id} value={v.id}>{v.item_name} — {v.name} ({v.code})</option>
            ))}
          </select>
        </Field>
        <Field label="Quantity requested" htmlFor="rl-qty" required>
          <Input id="rl-qty" type="number" min="1" step="any" value={lineForm.qtyRequested}
            onChange={(e) => setLineForm({ ...lineForm, qtyRequested: e.target.value })} placeholder="e.g. 100" />
        </Field>
      </FormDialog>

      {/* Issue stock dialog */}
      <FormDialog
        open={openIssue}
        onOpenChange={setOpenIssue}
        title="Issue stock"
        description="Enter how many to issue for each item. You can issue less than the full outstanding amount — the remainder stays open for a future issue."
        submitLabel="Post issue note"
        disabled={issueLines.length === 0 || !serialsReady}
        onSubmit={async () => {
          await api.post(`/inventory/requisitions/${id}/issues`, { lines: issueLines });
          toast.success("Issue note posted. Stock balances updated.");
          qc.invalidateQueries({ queryKey: ["inventory-requisition", id] });
          qc.invalidateQueries({ queryKey: ["inventory-serials"] });
        }}
      >
        <div className="rounded-lg border divide-y text-sm">
          {req.lines.filter((l) => Number(l.qty_balance) > 0).map((l) => (
            <div key={l.id} className="px-3 py-2">
            <div className="grid grid-cols-3 items-center gap-3">
              <div className="col-span-2">
                <div className="font-medium">{l.item_name}</div>
                <div className="text-xs text-muted-foreground">{l.variant_name} · outstanding: {Number(l.qty_balance).toLocaleString()} {l.unit_of_measure}</div>
              </div>
              <Input
                type="number"
                min="0"
                max={Number(l.qty_balance)}
                step="any"
                placeholder="0"
                value={issueQtys[l.id] ?? ""}
                onChange={(e) => setIssueQtys({ ...issueQtys, [l.id]: e.target.value })}
                className="text-right"
                aria-label={`Quantity of ${l.variant_name} to issue`}
              />
            </div>
            {l.serial_tracked && Number(issueQtys[l.id] ?? 0) > 0 && (
              <div className="mt-2">
                <div className="mb-1 text-xs text-muted-foreground">Tick the serial numbers handed over</div>
                <SerialPicker variantId={l.variant_id} storeId={req.store_id}
                  count={Number.isInteger(Number(issueQtys[l.id])) ? Number(issueQtys[l.id]) : 0}
                  value={issueSerials[l.id] ?? []} onChange={(v) => setIssueSerials({ ...issueSerials, [l.id]: v })}
                  captured={issueCaptured[l.id] ?? []} onCapturedChange={(v) => setIssueCaptured({ ...issueCaptured, [l.id]: v })} />
              </div>
            )}
            </div>
          ))}
          {req.lines.every((l) => Number(l.qty_balance) === 0) && (
            <div className="px-3 py-4 text-sm text-muted-foreground text-center">All items fully issued.</div>
          )}
        </div>
        {issueLines.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Issuing {issueLines.length} line{issueLines.length > 1 ? "s" : ""}. Stock balances will be reduced immediately on posting.
          </p>
        )}
      </FormDialog>
    </>
  );
}
