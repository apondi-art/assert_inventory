"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { PageHeader } from "@/components/patterns/page-header";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { StorePicker, StoreItemPicker } from "@/components/patterns/pickers";
import { SerialPicker } from "@/components/inventory/serials";
import { api } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";

interface StockLossRow {
  id: string;
  store_name?: string;
  item_name?: string;
  variant_name?: string;
  loss_date: string;
  loss_type: string;
  quantity: string;
  unit_cost: string;
  loss_value: string;
  state: string;
}

const STATE_BADGE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-green-100 text-green-800",
  rejected: "bg-muted text-muted-foreground",
};

const LOSS_TYPE_LABEL: Record<string, string> = {
  damage: "Damage",
  expiry: "Expiry",
  theft: "Theft",
  shortage: "Shortage",
  other: "Other",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function StockLossesListPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({
    storeId: "", variantId: "", lossDate: "", lossType: "damage",
    quantity: "", policeRef: "", ownerUnitId: "", notes: "",
  });
  // Serial-tracked items: the units written off (the picker shows only for those).
  const [serials, setSerials] = useState<string[]>([]);

  const deptsQ = useQuery<{ id: string; name: string }[]>({
    queryKey: ["core-depts"],
    queryFn: () => api.get("/core/org?kind=department"),
    staleTime: 60_000,
  });
  const depts = deptsQ.data ?? [];

  const q = useQuery<StockLossRow[]>({
    queryKey: ["legal-stock-losses"],
    queryFn: () => api.get("/legal/stock-losses"),
    staleTime: 15_000,
  });

  const canCreate = can("registers.legal.create");
  const rows = q.data ?? [];
  const formOk = form.storeId.trim().length > 0 && form.variantId.trim().length > 0 &&
    Number(form.quantity) > 0 && form.lossType && serials.length <= Number(form.quantity);

  return (
    <>
      <PageHeader
        title="Stock Losses Register"
        description="Inventory items lost, damaged, or expired. Approved write-offs reduce stock balances."
        actions={
          canCreate && (
            <Button onClick={() => { setForm({ storeId: "", variantId: "", lossDate: "", lossType: "damage", quantity: "", policeRef: "", ownerUnitId: "", notes: "" }); setSerials([]); setOpenNew(true); }}>
              <Plus className="size-4" /> Record Loss
            </Button>
          )
        }
      />

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "store_name", label: "Store", render: (r) => r.store_name ?? "—" },
          { key: "item_name", label: "Item", render: (r) => r.item_name ?? "—" },
          { key: "variant_name", label: "Variant", render: (r) => r.variant_name ?? "—" },
          { key: "loss_date", label: "Loss date", render: (r) => fmtDate(r.loss_date) },
          { key: "loss_type", label: "Type", render: (r) => LOSS_TYPE_LABEL[r.loss_type] ?? r.loss_type },
          { key: "quantity", label: "Quantity", align: "right", render: (r) => Number(r.quantity).toLocaleString("en-KE") },
          { key: "loss_value", label: "Loss value (KES)", align: "right", render: (r) => fmt(r.loss_value) },
          {
            key: "state",
            label: "State",
            render: (r) => (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[r.state] ?? "bg-muted text-muted-foreground"}`}>
                {r.state}
              </span>
            ),
          },
        ]}
        onRowClick={(r) => router.push(`/registers/legal/stock-losses/${r.id}`)}
        empty="No stock losses recorded yet."
      />

      <FormDialog
        open={openNew}
        onOpenChange={setOpenNew}
        title="Record Stock Loss"
        description="Record an inventory item that has been lost, damaged, or expired. Unit cost and loss value will be computed from the current stock balance."
        submitLabel="Record Loss"
        disabled={!formOk}
        onSubmit={async () => {
          const created = await api.post<{ id: string }>("/legal/stock-losses", {
            storeId: form.storeId,
            variantId: form.variantId,
            lossDate: form.lossDate || undefined,
            lossType: form.lossType,
            quantity: Number(form.quantity),
            policeRef: form.policeRef || null,
            ownerUnitId: form.ownerUnitId || null,
            notes: form.notes || null,
            ...(serials.length && { serialNos: serials }),
          });
          toast.success("Stock loss recorded.");
          qc.invalidateQueries({ queryKey: ["legal-stock-losses"] });
          router.push(`/registers/legal/stock-losses/${created.id}`);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Store" htmlFor="sl-store" required>
            <StorePicker id="sl-store" value={form.storeId} onChange={(v) => { setForm({ ...form, storeId: v, variantId: v === form.storeId ? form.variantId : "" }); if (v !== form.storeId) setSerials([]); }} />
          </Field>
          <Field label="Item" htmlFor="sl-variant" required>
            <StoreItemPicker id="sl-variant" storeId={form.storeId} value={form.variantId} onChange={(v) => { setForm({ ...form, variantId: v }); setSerials([]); }} />
          </Field>
          <Field label="Loss date" htmlFor="sl-date">
            <Input id="sl-date" type="date" value={form.lossDate} onChange={(e) => setForm({ ...form, lossDate: e.target.value })} />
          </Field>
          <Field label="Loss type" htmlFor="sl-type" required>
            <select
              id="sl-type"
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
              value={form.lossType}
              onChange={(e) => setForm({ ...form, lossType: e.target.value })}
            >
              <option value="damage">Damage</option>
              <option value="expiry">Expiry</option>
              <option value="theft">Theft</option>
              <option value="shortage">Shortage</option>
              <option value="other">Other</option>
            </select>
          </Field>
          <Field label="Quantity" htmlFor="sl-qty" required>
            <Input id="sl-qty" type="number" min="0.0001" step="0.0001" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} placeholder="0" />
          </Field>
          <Field label="Police ref (theft)" htmlFor="sl-police">
            <Input id="sl-police" value={form.policeRef} onChange={(e) => setForm({ ...form, policeRef: e.target.value })} placeholder="e.g. OB/2026/001" />
          </Field>
          <Field label="Department" htmlFor="sl-unit">
            <SimpleSelect
              id="sl-unit"
              value={form.ownerUnitId}
              onChange={(v) => setForm({ ...form, ownerUnitId: v })}
              options={depts.map((d) => ({ value: d.id, label: d.name }))}
              placeholder="Choose department…"
            />
          </Field>
        </div>
        {form.storeId && form.variantId && Number(form.quantity) > 0 && (
          <SerialPicker variantId={form.variantId} storeId={form.storeId}
            count={Number.isInteger(Number(form.quantity)) ? Number(form.quantity) : 0} value={serials} onChange={setSerials} />
        )}
        <Field label="Notes" htmlFor="sl-notes">
          <Input id="sl-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
    </>
  );
}
