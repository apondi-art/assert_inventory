"use client";

import { Plus, ChevronRight } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/patterns/page-header";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { SimpleSelect } from "@/components/ui/simple-select";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { api } from "@/lib/api";
import { expand } from "@/lib/abbreviations";
import { useAuth } from "@/components/providers/providers";

interface StoreOption { id: string; code: string; name: string }
interface GrnRow {
  id: string;
  doc_no?: string;
  store_name: string;
  store_code: string;
  supplier_name: string;
  lpo_ref?: string;
  delivery_note?: string;
  received_on: string;
  state: string;
}

const STATE_BADGE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  submitted: "bg-blue-100 text-blue-800",
  in_approval: "bg-amber-100 text-amber-800",
  posted: "bg-green-100 text-green-800",
  returned: "bg-orange-100 text-orange-800",
  rejected: "bg-red-100 text-red-800",
  cancelled: "bg-muted text-muted-foreground",
};

export default function GrnListPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();

  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({
    storeId: "", supplierName: "", lpoRef: "", deliveryNote: "", invoiceRef: "", receivedOn: "", notes: "",
  });

  const storesQ = useQuery<StoreOption[]>({
    queryKey: ["inventory-stores"],
    queryFn: () => api.get("/inventory/stores"),
    staleTime: 60_000,
  });

  const grnsQ = useQuery<GrnRow[]>({
    queryKey: ["inventory-grns"],
    queryFn: () => api.get("/inventory/grns"),
    staleTime: 15_000,
  });

  const canCreate = can("inventory.grn.create");
  const stores = storesQ.data ?? [];
  const grns = grnsQ.data ?? [];

  const formOk = !!form.storeId && form.supplierName.trim().length >= 2;

  return (
    <>
      <PageHeader
        title="Goods Received Notes"
        description="Record supplier deliveries into a store. The Departmental Accounting Officer inspects and approves before stock levels are updated."
        actions={
          canCreate && (
            <Button onClick={() => { setForm({ storeId: "", supplierName: "", lpoRef: "", deliveryNote: "", invoiceRef: "", receivedOn: "", notes: "" }); setOpenNew(true); }}>
              <Plus className="size-4" /> New GRN
            </Button>
          )
        }
      />

      <ResponsiveTable
        rows={grns}
        rowKey={(r) => r.id}
        columns={[
          {
            key: "doc_no",
            label: `${expand("GRN")} No.`,
            render: (r) => (
              <span className="font-mono text-sm">{r.doc_no ?? <span className="text-muted-foreground italic">Draft</span>}</span>
            ),
          },
          {
            key: "state",
            label: "State",
            render: (r) => (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[r.state] ?? "bg-muted text-muted-foreground"}`}>
                {r.state.replace("_", " ")}
              </span>
            ),
          },
          { key: "store_name", label: "Store" },
          { key: "supplier_name", label: "Supplier" },
          { key: "lpo_ref", label: `${expand("LPO")} ref`, render: (r) => r.lpo_ref ?? "—" },
          {
            key: "received_on",
            label: "Date received",
            render: (r) => new Date(r.received_on).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }),
          },
        ]}
        actions={(r) => (
          <Button size="sm" variant="ghost" onClick={() => router.push(`/registers/inventory/grn/${r.id}`)}>
            Open <ChevronRight className="size-3" />
          </Button>
        )}
        empty="No GRNs yet. Click 'New GRN' when goods arrive from a supplier."
      />

      <FormDialog
        open={openNew}
        onOpenChange={setOpenNew}
        title="New Goods Received Note"
        description="Start a GRN to record a supplier delivery. Add line items (variants and quantities) after creating it. Attach the supplier's delivery note and invoice as scanned PDFs."
        submitLabel="Create GRN"
        disabled={!formOk}
        onSubmit={async () => {
          const created = await api.post<{ id: string }>("/inventory/grns", {
            storeId: form.storeId,
            supplierName: form.supplierName,
            lpoRef: form.lpoRef || null,
            deliveryNote: form.deliveryNote || null,
            invoiceRef: form.invoiceRef || null,
            receivedOn: form.receivedOn || undefined,
            notes: form.notes || null,
          });
          toast.success("GRN created. Now add line items.");
          qc.invalidateQueries({ queryKey: ["inventory-grns"] });
          router.push(`/registers/inventory/grn/${created.id}`);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Receiving store" htmlFor="grn-store" required>
            <SimpleSelect
              id="grn-store"
              value={form.storeId}
              onChange={(v) => setForm({ ...form, storeId: v })}
              options={stores.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` }))}
              placeholder="Choose a store…"
            />
          </Field>
          <Field label="Date received" htmlFor="grn-date">
            <Input
              id="grn-date"
              type="date"
              value={form.receivedOn}
              onChange={(e) => setForm({ ...form, receivedOn: e.target.value })}
            />
          </Field>
          <Field label="Supplier name" htmlFor="grn-supplier" required>
            <Input
              id="grn-supplier"
              value={form.supplierName}
              onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
              placeholder="e.g. Bidco Africa Ltd"
            />
          </Field>
          <Field label="LPO / purchase order ref" htmlFor="grn-lpo">
            <Input
              id="grn-lpo"
              value={form.lpoRef}
              onChange={(e) => setForm({ ...form, lpoRef: e.target.value })}
              placeholder="e.g. LPO/2026-27/001234"
            />
          </Field>
          <Field label="Supplier delivery note no." htmlFor="grn-dn">
            <Input
              id="grn-dn"
              value={form.deliveryNote}
              onChange={(e) => setForm({ ...form, deliveryNote: e.target.value })}
              placeholder="e.g. DN-98765"
            />
          </Field>
          <Field label="Supplier invoice ref" htmlFor="grn-inv">
            <Input
              id="grn-inv"
              value={form.invoiceRef}
              onChange={(e) => setForm({ ...form, invoiceRef: e.target.value })}
              placeholder="e.g. INV-2026-0042"
            />
          </Field>
        </div>
        <Field label="Notes" htmlFor="grn-notes">
          <Input
            id="grn-notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Optional — any delivery remarks"
          />
        </Field>
      </FormDialog>
    </>
  );
}
