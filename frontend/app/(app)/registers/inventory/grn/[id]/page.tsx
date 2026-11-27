"use client";

import { use, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, Plus, Paperclip, AlertCircle, CheckCircle2,
  Send, Undo2,
} from "lucide-react";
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
import { ApprovalStatus } from "@/components/workflow/approval-status";
import { SerialChips, SerialTextInput, parseSerialText, repeatedSerials } from "@/components/inventory/serials";

interface GrnLine {
  id: string;
  variant_id: string;
  variant_code: string;
  variant_name: string;
  item_name: string;
  unit_of_measure: string;
  quantity: string;
  unit_cost: string;
  line_total: string;
  capitalisation_flag: boolean;
  capitalisation_threshold?: string;
  asset_class_code?: string;
  asset_reg_id?: string;
  serial_tracked: boolean;
  serial_nos: string[];
}

interface GrnDetail {
  id: string;
  doc_no?: string;
  store_name: string;
  store_code: string;
  store_id: string;
  supplier_name: string;
  lpo_ref?: string;
  delivery_note?: string;
  invoice_ref?: string;
  received_on: string;
  notes?: string;
  state: string;
  workflow_instance_id?: string;
  lines: GrnLine[];
}

interface VariantSearchResult {
  id: string;
  code: string;
  name: string;
  item_name: string;
  unit_of_measure: string;
  serial_tracked: boolean;
}

/** Serial list typed for `qty` units: no repeats, not more than the quantity, whole units only. */
function serialsOk(text: string, qty: number) {
  const s = parseSerialText(text);
  return Number.isInteger(qty) && s.length <= qty && repeatedSerials(s).length === 0;
}

const EDITABLE = ["draft", "returned"];

export default function GrnDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const [openLine, setOpenLine] = useState(false);
  const [lineForm, setLineForm] = useState({ variantId: "", quantity: "", unitCost: "", serials: "" });
  const [serialLine, setSerialLine] = useState<GrnLine | null>(null);
  const [serialText, setSerialText] = useState("");
  const [variantSearch, setVariantSearch] = useState("");
  const [dialog, setDialog] = useState<null | "submit" | "recall">(null);

  const q = useQuery<GrnDetail>({
    queryKey: ["inventory-grn", id],
    queryFn: () => api.get(`/inventory/grns/${id}`),
    staleTime: 15_000,
  });

  const attachmentsQ = useQuery({
    queryKey: ["attachments", "inventory.grn", id],
    queryFn: () => api.get<any[]>("/attachments", { ownerType: "inventory.grn", ownerId: id }),
  });

  // variant search for add-line dialog
  const variantsQ = useQuery<VariantSearchResult[]>({
    queryKey: ["grn-variant-search", variantSearch],
    queryFn: async () => {
      const items = await api.get<any[]>("/inventory/items");
      // flatten to variants — a simple workaround until a dedicated search endpoint exists
      const results: VariantSearchResult[] = [];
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
    enabled: openLine,
  });

  const submit = useMutation({
    mutationFn: () => api.post(`/workflow/documents/GRN/${id}/submit`, {}, { idempotent: true }),
    onSuccess: () => { toast.success("Submitted for Departmental Accounting Officer approval"); qc.invalidateQueries({ queryKey: ["inventory-grn", id] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const recall = useMutation({
    mutationFn: () => api.post(`/workflow/documents/GRN/${id}/withdraw`, { kind: "recall" }),
    onSuccess: () => { toast.success("Recalled to draft"); qc.invalidateQueries({ queryKey: ["inventory-grn", id] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const uploadAttachment = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      const uploaded = await api.upload<{ id: string }>("/files", form);
      await api.post("/attachments", {
        ownerType: "inventory.grn", ownerId: id,
        docType: "supporting", fileId: uploaded.id,
      });
    },
    onSuccess: () => { toast.success("Document attached"); qc.invalidateQueries({ queryKey: ["attachments", "inventory.grn", id] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const grn = q.data;
  const canCreate = can("inventory.grn.create");
  const isEditable = grn && EDITABLE.includes(grn.state);
  const canSubmit = isEditable && canCreate;
  const canRecall = grn && ["submitted", "in_approval"].includes(grn.state) && canCreate;
  const isPending = grn && ["submitted", "in_approval"].includes(grn.state);

  const grandTotal = (grn?.lines ?? []).reduce((s, l) => s + Number(l.line_total), 0);
  const chosenVariant = (variantsQ.data ?? []).find((v) => v.id === lineForm.variantId);
  const lineFormOk = !!lineForm.variantId && Number(lineForm.quantity) > 0 && Number(lineForm.unitCost) >= 0
    && (!chosenVariant?.serial_tracked || serialsOk(lineForm.serials, Number(lineForm.quantity)));
  const missingSerials = (grn?.lines ?? []).filter((l) => l.serial_tracked && (l.serial_nos?.length ?? 0) < Number(l.quantity));

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!grn) return <div className="p-8 text-destructive">GRN not found.</div>;

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/inventory/grn" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Goods Received Notes
        </Link>
      </div>

      <PageHeader
        title={grn.doc_no ?? "Draft GRN"}
        description={`${grn.supplier_name} → ${grn.store_name} · ${new Date(grn.received_on).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" })}`}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={grn.state} />
            {isEditable && canCreate && (
              <Button variant="outline" size="sm" onClick={() => { setLineForm({ variantId: "", quantity: "", unitCost: "", serials: "" }); setVariantSearch(""); setOpenLine(true); }}>
                <Plus className="size-4" /> Add line
              </Button>
            )}
            {canSubmit && grn.lines.length > 0 && (
              <Button onClick={() => setDialog("submit")}>
                <Send className="size-4" /> Submit for approval
              </Button>
            )}
            {canRecall && (
              <Button variant="outline" onClick={() => setDialog("recall")}>
                <Undo2 className="size-4" /> Recall
              </Button>
            )}
          </div>
        }
      />

      {isEditable && missingSerials.length > 0 && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-warning-soft-foreground/30 bg-warning-soft px-4 py-3 text-sm text-warning-soft-foreground">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          Enter a serial number for every unit of {missingSerials.map((l) => l.variant_name).join(", ")} before submitting. Use &ldquo;Serial numbers&rdquo; on the line.
        </div>
      )}

      {/* Pending banner */}
      {isPending && <ApprovalStatus instanceId={grn.workflow_instance_id} fallback="Waiting for the Departmental Accounting Officer to inspect and approve." />}

      {/* Posted banner */}
      {grn.state === "posted" && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-700">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          Stock levels updated. Moving average costs recalculated.
          {grn.lines.some((l) => l.asset_reg_id) && (
            <span className="ml-1">Draft asset registrations created for capitalised items.</span>
          )}
        </div>
      )}

      {/* GRN header metadata */}
      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div><div className="text-xs text-muted-foreground">Store</div><div className="font-medium">{grn.store_name}</div></div>
        <div><div className="text-xs text-muted-foreground">Supplier</div><div>{grn.supplier_name}</div></div>
        <div>
          <div className="text-xs text-muted-foreground">Date received</div>
          <div>{new Date(grn.received_on).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" })}</div>
        </div>
        <div><div className="text-xs text-muted-foreground">Lines</div><div>{grn.lines.length}</div></div>
        {grn.lpo_ref && <div><div className="text-xs text-muted-foreground">LPO ref</div><div className="font-mono text-xs">{grn.lpo_ref}</div></div>}
        {grn.delivery_note && <div><div className="text-xs text-muted-foreground">Delivery note no.</div><div className="font-mono text-xs">{grn.delivery_note}</div></div>}
        {grn.invoice_ref && <div><div className="text-xs text-muted-foreground">Invoice ref</div><div className="font-mono text-xs">{grn.invoice_ref}</div></div>}
        {grn.notes && <div className="col-span-2 sm:col-span-4"><div className="text-xs text-muted-foreground">Notes</div><div>{grn.notes}</div></div>}
      </div>

      {/* Line items */}
      <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wide">Line items</h2>

      <ResponsiveTable
        rows={grn.lines}
        rowKey={(r) => r.id}
        columns={[
          { key: "item_name", label: "Item" },
          {
            key: "variant_name",
            label: "Variant / make",
            render: (r) => (
              <div className="space-y-1">
                <div>{r.variant_name}</div>
                {r.serial_tracked && <SerialChips serials={r.serial_nos} of={Number(r.quantity)} />}
              </div>
            ),
          },
          { key: "unit_of_measure", label: "Unit" },
          { key: "quantity", label: "Qty", align: "right", render: (r) => Number(r.quantity).toLocaleString() },
          { key: "unit_cost", label: "Unit cost (KES)", align: "right", render: (r) => Number(r.unit_cost).toLocaleString(undefined, { minimumFractionDigits: 2 }) },
          { key: "line_total", label: "Line total (KES)", align: "right", render: (r) => Number(r.line_total).toLocaleString(undefined, { minimumFractionDigits: 2 }) },
          {
            key: "capitalisation_flag",
            label: "Capitalise",
            render: (r) => r.capitalisation_flag
              ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">≥ KES {Number(r.capitalisation_threshold).toLocaleString()}</span>
              : <span className="text-xs text-muted-foreground">No</span>,
          },
          {
            key: "asset_reg_id",
            label: "Asset REG",
            render: (r) => r.asset_reg_id
              ? <span className="inline-flex items-center gap-1 text-xs text-green-700"><CheckCircle2 className="size-3" /> Created</span>
              : null,
          },
        ]}
        actions={isEditable && canCreate
          ? (r) => (
            <div className="flex justify-end gap-1">
            {r.serial_tracked && (
              <Button size="sm" variant="ghost" onClick={() => { setSerialLine(r); setSerialText((r.serial_nos ?? []).join("\n")); }}>
                Serial numbers
              </Button>
            )}
            <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive"
              onClick={async () => {
                await api.del(`/inventory/grns/${id}/lines/${r.id}`);
                toast.success("Line removed.");
                qc.invalidateQueries({ queryKey: ["inventory-grn", id] });
              }}>
              Remove
            </Button>
            </div>
          )
          : undefined}
        empty={isEditable ? "No lines yet. Click 'Add line' to record what was delivered." : "No lines."}
      />

      {grn.lines.length > 0 && (
        <div className="mt-2 flex justify-end">
          <div className="rounded-lg border bg-muted/40 px-4 py-2 text-sm">
            <span className="text-muted-foreground">Grand total: </span>
            <span className="font-semibold">KES {grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>
        </div>
      )}

      {/* Attachments */}
      <div className="mt-8 rounded-xl border bg-card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Paperclip className="size-4" /> Supporting documents
          </h3>
          {isEditable && canCreate && (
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
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploadAttachment.isPending}>
                <Paperclip className="size-3.5" />
                {uploadAttachment.isPending ? "Uploading…" : "Attach document"}
              </Button>
            </>
          )}
        </div>

        <p className="mb-3 text-xs text-muted-foreground">
          Attach the supplier&apos;s delivery note and invoice as scanned PDFs or images. Departmental Accounting Officer will review these before approving.
        </p>

        {attachmentsQ.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!attachmentsQ.isLoading && (!attachmentsQ.data || attachmentsQ.data.length === 0) && (
          <p className="text-sm text-muted-foreground">
            {isEditable ? "No documents attached yet. Attach the delivery note and invoice before submitting." : "No documents attached."}
          </p>
        )}
        {attachmentsQ.data && attachmentsQ.data.length > 0 && (
          <ul className="divide-y text-sm">
            {attachmentsQ.data.map((att: any) => (
              <li key={att.id} className="flex items-center justify-between py-2">
                <span>{att.original_name ?? att.doc_type}</span>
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

      {/* Dialogs */}
      <ConfirmDialog
        open={dialog === "submit"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Submit GRN for approval"
        description="This will send the GRN to Departmental Accounting Officer for inspection and acceptance. Make sure you have attached the supplier's delivery note and invoice."
        confirmLabel="Submit"
        onConfirm={() => { submit.mutate(); setDialog(null); return Promise.resolve(); }}
      />

      <ConfirmDialog
        open={dialog === "recall"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Recall GRN"
        description="This will return the GRN to draft so you can make changes."
        confirmLabel="Recall"
        onConfirm={() => { recall.mutate(); setDialog(null); return Promise.resolve(); }}
      />

      {/* Add line dialog */}
      <FormDialog
        open={openLine}
        onOpenChange={setOpenLine}
        title="Add line to GRN"
        description="Select the variant (specific make/model) delivered and enter the quantity and unit cost from the supplier's delivery note."
        submitLabel="Add line"
        disabled={!lineFormOk}
        onSubmit={async () => {
          await api.post(`/inventory/grns/${id}/lines`, {
            variantId: lineForm.variantId,
            quantity: Number(lineForm.quantity),
            unitCost: Number(lineForm.unitCost),
            ...(chosenVariant?.serial_tracked && { serialNos: parseSerialText(lineForm.serials) }),
          });
          toast.success("Line added.");
          qc.invalidateQueries({ queryKey: ["inventory-grn", id] });
        }}
      >
        <Field label="Search item or variant name" htmlFor="line-search">
          <Input
            id="line-search"
            placeholder="Type to filter…"
            value={variantSearch}
            onChange={(e) => setVariantSearch(e.target.value)}
          />
        </Field>

        <Field label="Variant" htmlFor="line-variant" required>
          <select
            id="line-variant"
            value={lineForm.variantId}
            onChange={(e) => setLineForm({ ...lineForm, variantId: e.target.value })}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
          >
            <option value="">Choose a variant…</option>
            {variantsQ.isLoading && <option disabled>Loading variants…</option>}
            {(variantsQ.data ?? []).map((v) => (
              <option key={v.id} value={v.id}>{v.item_name} — {v.name} ({v.code})</option>
            ))}
          </select>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Quantity" htmlFor="line-qty" required>
            <Input
              id="line-qty"
              type="number"
              min="0.001"
              step="any"
              value={lineForm.quantity}
              onChange={(e) => setLineForm({ ...lineForm, quantity: e.target.value })}
              placeholder="e.g. 100"
            />
          </Field>
          <Field label="Unit cost (KES)" htmlFor="line-cost" required>
            <Input
              id="line-cost"
              type="number"
              min="0"
              step="0.01"
              value={lineForm.unitCost}
              onChange={(e) => setLineForm({ ...lineForm, unitCost: e.target.value })}
              placeholder="e.g. 850.00"
            />
          </Field>
        </div>

        {chosenVariant?.serial_tracked && (
          <Field label="Serial numbers" htmlFor="line-serials"
            hint="This item is tracked by serial number. Enter one per unit now, or add them later from the line before submitting.">
            <SerialTextInput id="line-serials" value={lineForm.serials} onChange={(v) => setLineForm({ ...lineForm, serials: v })} quantity={Number(lineForm.quantity)} />
          </Field>
        )}

        {lineForm.unitCost && lineForm.quantity && (
          <div className="rounded-md bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
            Line total: <span className="font-medium text-foreground">
              KES {(Number(lineForm.quantity) * Number(lineForm.unitCost)).toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
          </div>
        )}

        <div className="flex items-start gap-2 rounded-md bg-blue-50 px-3 py-2 text-xs text-blue-700">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          Variants flagged for capitalisation will auto-create a draft asset registration when this GRN is posted.
        </div>
      </FormDialog>

      {/* Serial numbers for a line */}
      <FormDialog
        open={!!serialLine}
        onOpenChange={(o) => !o && setSerialLine(null)}
        title={`Serial numbers — ${serialLine?.variant_name ?? ""}`}
        description={`One serial number per unit received (${Number(serialLine?.quantity ?? 0).toLocaleString()} units).`}
        submitLabel="Save serial numbers"
        disabled={!serialLine || !serialsOk(serialText, Number(serialLine.quantity))}
        onSubmit={async () => {
          await api.patch(`/inventory/grns/${id}/lines/${serialLine!.id}`, { serialNos: parseSerialText(serialText) });
          toast.success("Serial numbers saved.");
          qc.invalidateQueries({ queryKey: ["inventory-grn", id] });
        }}
      >
        <Field label="Serial numbers" htmlFor="grn-serials">
          <SerialTextInput id="grn-serials" value={serialText} onChange={setSerialText} quantity={Number(serialLine?.quantity ?? 0)} />
        </Field>
      </FormDialog>
    </>
  );
}
