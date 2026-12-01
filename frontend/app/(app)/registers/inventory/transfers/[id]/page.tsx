"use client";

import { use, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, CheckCircle2, ArrowRight } from "lucide-react";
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
import { SerialChips, SerialPicker } from "@/components/inventory/serials";
import { RecordAttachments } from "@/components/patterns/attachments";

interface TransferLine {
  id: string;
  variant_id: string;
  variant_code: string;
  variant_name: string;
  item_name: string;
  unit_of_measure: string;
  quantity: string;
  unit_cost: string;
  line_total: string;
  serial_tracked: boolean;
  serial_nos: string[];
  /** Serials typed for units that moved with none on record. */
  captured_serial_nos: string[];
}

interface TransferDetail {
  id: string;
  doc_no?: string;
  from_store_id: string;
  from_store_name: string;
  to_store_name: string;
  transfer_date: string;
  reason?: string;
  notes?: string;
  state: string;
  created_by?: string | null;
  lines: TransferLine[];
}

interface VariantOption { id: string; code: string; name: string; item_name: string; unit_of_measure: string; serial_tracked: boolean }

export default function StoreTransferDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can, me } = useAuth();
  const qc = useQueryClient();

  const [openLine, setOpenLine] = useState(false);
  const [lineForm, setLineForm] = useState<{ variantId: string; quantity: string; serials: string[]; captured: string[] }>({ variantId: "", quantity: "", serials: [], captured: [] });
  const [variantSearch, setVariantSearch] = useState("");
  const [confirmPost, setConfirmPost] = useState(false);

  const q = useQuery<TransferDetail>({
    queryKey: ["inventory-transfer", id],
    queryFn: () => api.get(`/inventory/transfers/${id}`),
    staleTime: 15_000,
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
    enabled: openLine,
  });

  const postTransfer = useMutation({
    mutationFn: () => api.post(`/inventory/transfers/${id}/post`, {}),
    onSuccess: () => { toast.success("Transfer posted. Stock balances updated."); qc.invalidateQueries({ queryKey: ["inventory-transfer", id] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const transfer = q.data;
  const canCreate = can("inventory.transfer.create");
  // Posting needs the approve permission and someone other than whoever raised the transfer (the server checks too).
  const raisedByMe = !!transfer?.created_by && transfer.created_by === me?.user.id;
  const canPost = can("inventory.transfer.approve") && !raisedByMe;
  const isDraft = transfer?.state === "draft";
  const grandTotal = (transfer?.lines ?? []).reduce((s, l) => s + Number(l.line_total), 0);
  const chosenVariant = (variantsQ.data ?? []).find((v) => v.id === lineForm.variantId);
  const lineQty = Number(lineForm.quantity);
  const lineOk = !!lineForm.variantId && lineQty > 0
    // Serial-tracked: whole units, at most one serial each. The server checks enough are named.
    && (!chosenVariant?.serial_tracked || (Number.isInteger(lineQty) && lineForm.serials.length + lineForm.captured.length <= lineQty));

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!transfer) return <div className="p-8 text-destructive">Transfer not found.</div>;

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/inventory/transfers" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Store transfers
        </Link>
      </div>

      <PageHeader
        title={transfer.doc_no ?? "Draft Transfer"}
        description={`${transfer.from_store_name} → ${transfer.to_store_name} · ${new Date(transfer.transfer_date).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" })}`}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={transfer.state} />
            {isDraft && canCreate && (
              <Button variant="outline" size="sm" onClick={() => { setLineForm({ variantId: "", quantity: "", serials: [], captured: [] }); setVariantSearch(""); setOpenLine(true); }}>
                <Plus className="size-4" /> Add item
              </Button>
            )}
            {isDraft && canPost && transfer.lines.length > 0 && (
              <Button onClick={() => setConfirmPost(true)}>
                <CheckCircle2 className="size-4" /> Post transfer
              </Button>
            )}
          </div>
        }
      />

      {isDraft && raisedByMe && transfer.lines.length > 0 && (
        <p className="mt-4 rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          You raised this transfer, so another storekeeper must check and post it.
        </p>
      )}

      {transfer.state === "posted" && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-green-500/30 bg-green-50 px-4 py-3 text-sm text-green-700">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          Posted — stock moved from <strong className="mx-1">{transfer.from_store_name}</strong>
          <ArrowRight className="size-4 shrink-0" />
          <strong className="mx-1">{transfer.to_store_name}</strong>.
        </div>
      )}

      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div><div className="text-xs text-muted-foreground">From</div><div className="font-medium">{transfer.from_store_name}</div></div>
        <div><div className="text-xs text-muted-foreground">To</div><div className="font-medium">{transfer.to_store_name}</div></div>
        <div>
          <div className="text-xs text-muted-foreground">Date</div>
          <div>{new Date(transfer.transfer_date).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" })}</div>
        </div>
        <div><div className="text-xs text-muted-foreground">Lines</div><div>{transfer.lines.length}</div></div>
        {transfer.reason && <div className="col-span-2 sm:col-span-4"><div className="text-xs text-muted-foreground">Reason</div><div>{transfer.reason}</div></div>}
      </div>

      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Items</h2>

      <ResponsiveTable
        rows={transfer.lines}
        rowKey={(r) => r.id}
        columns={[
          { key: "item_name", label: "Item" },
          {
            key: "variant_name",
            label: "Variant",
            render: (r) => (
              <div className="space-y-1">
                <div>{r.variant_name}</div>
                {r.serial_tracked && <SerialChips serials={r.serial_nos} />}
                {r.serial_tracked && (r.captured_serial_nos ?? []).length > 0 && (
                  <div className="text-xs text-muted-foreground">Newly recorded: <SerialChips serials={r.captured_serial_nos} /></div>
                )}
              </div>
            ),
          },
          { key: "unit_of_measure", label: "Unit" },
          { key: "quantity", label: "Qty", align: "right", render: (r) => Number(r.quantity).toLocaleString() },
          {
            key: "unit_cost",
            label: "Unit cost (KES)",
            align: "right",
            render: (r) => Number(r.unit_cost) > 0
              ? Number(r.unit_cost).toLocaleString(undefined, { minimumFractionDigits: 2 })
              : <span className="text-muted-foreground text-xs">On post</span>,
          },
          {
            key: "line_total",
            label: "Line total (KES)",
            align: "right",
            render: (r) => Number(r.line_total) > 0
              ? Number(r.line_total).toLocaleString(undefined, { minimumFractionDigits: 2 })
              : "—",
          },
        ]}
        actions={isDraft && canCreate
          ? (r) => (
            <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive"
              onClick={async () => {
                await api.del(`/inventory/transfers/${id}/lines/${r.id}`);
                toast.success("Line removed.");
                qc.invalidateQueries({ queryKey: ["inventory-transfer", id] });
              }}>
              Remove
            </Button>
          )
          : undefined}
        empty={isDraft ? "No items yet. Click 'Add item' to select what to transfer." : "No items."}
      />

      {transfer.lines.length > 0 && transfer.state === "posted" && (
        <div className="mt-2 flex justify-end">
          <div className="rounded-lg border bg-muted/40 px-4 py-2 text-sm">
            <span className="text-muted-foreground">Total transferred: </span>
            <span className="font-semibold">KES {grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmPost}
        onOpenChange={(o) => !o && setConfirmPost(false)}
        title="Post store transfer"
        description="This will immediately move stock from the source store to the destination store. This cannot be undone."
        confirmLabel="Post transfer"
        onConfirm={() => { postTransfer.mutate(); setConfirmPost(false); return Promise.resolve(); }}
      />

      <FormDialog
        open={openLine}
        onOpenChange={setOpenLine}
        title="Add item to transfer"
        description="Select the variant and quantity to move. The system will check available stock in the source store when posting."
        submitLabel="Add item"
        disabled={!lineOk}
        onSubmit={async () => {
          await api.post(`/inventory/transfers/${id}/lines`, {
            variantId: lineForm.variantId,
            quantity: Number(lineForm.quantity),
            ...(chosenVariant?.serial_tracked && { serialNos: lineForm.serials, capturedSerialNos: lineForm.captured }),
          });
          toast.success("Item added.");
          qc.invalidateQueries({ queryKey: ["inventory-transfer", id] });
        }}
      >
        <Field label="Search item or variant" htmlFor="stl-search">
          <Input id="stl-search" placeholder="Type to filter…" value={variantSearch} onChange={(e) => setVariantSearch(e.target.value)} />
        </Field>
        <Field label="Variant" htmlFor="stl-variant" required>
          <select id="stl-variant" value={lineForm.variantId} onChange={(e) => setLineForm({ ...lineForm, variantId: e.target.value, serials: [], captured: [] })}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm">
            <option value="">Choose a variant…</option>
            {variantsQ.isLoading && <option disabled>Loading…</option>}
            {(variantsQ.data ?? []).map((v) => (
              <option key={v.id} value={v.id}>{v.item_name} — {v.name} ({v.code})</option>
            ))}
          </select>
        </Field>
        <Field label="Quantity" htmlFor="stl-qty" required>
          <Input id="stl-qty" type="number" min="0.001" step="any" value={lineForm.quantity}
            onChange={(e) => setLineForm({ ...lineForm, quantity: e.target.value })} placeholder="e.g. 50" />
        </Field>
        {chosenVariant?.serial_tracked && (
          <Field label="Serial numbers" hint={`Tick the units that move, from those in stock in ${transfer.from_store_name}. Units with no serial on record can move without one, or you can type theirs.`}>
            <SerialPicker key={chosenVariant.id} variantId={chosenVariant.id} storeId={transfer.from_store_id} count={Number.isInteger(lineQty) ? lineQty : 0}
              value={lineForm.serials} onChange={(serials) => setLineForm({ ...lineForm, serials })}
              captured={lineForm.captured} onCapturedChange={(captured) => setLineForm({ ...lineForm, captured })} />
          </Field>
        )}
      </FormDialog>
      <RecordAttachments ownerType="inventory.store_transfer" ownerId={id} attach={["inventory.transfer.create"]} hint="Signed delivery or issue voucher." className="mt-6 rounded-xl border bg-card p-5" />
    </>
  );
}
