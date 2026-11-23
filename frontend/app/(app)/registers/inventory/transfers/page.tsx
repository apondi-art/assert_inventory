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
import { StatusBadge } from "@/components/patterns/status-badge";
import { api } from "@/lib/api";
import { expand } from "@/lib/abbreviations";
import { useAuth } from "@/components/providers/providers";

interface StoreOption { id: string; code: string; name: string }
interface TransferRow {
  id: string;
  doc_no?: string;
  from_store_name: string;
  to_store_name: string;
  transfer_date: string;
  reason?: string;
  state: string;
}

export default function StoreTransfersPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();

  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({ fromStoreId: "", toStoreId: "", transferDate: "", reason: "", notes: "" });

  const storesQ = useQuery<StoreOption[]>({
    queryKey: ["inventory-stores"],
    queryFn: () => api.get("/inventory/stores"),
    staleTime: 60_000,
  });

  const transfersQ = useQuery<TransferRow[]>({
    queryKey: ["inventory-transfers"],
    queryFn: () => api.get("/inventory/transfers"),
    staleTime: 15_000,
  });

  const canCreate = can("inventory.store.create");
  const stores = storesQ.data ?? [];
  const transfers = transfersQ.data ?? [];
  const formOk = !!form.fromStoreId && !!form.toStoreId && form.fromStoreId !== form.toStoreId;

  return (
    <>
      <PageHeader
        title="Store Transfers"
        description="Move stock between stores. The source store balance decreases; the destination store balance increases at the same average cost."
        actions={
          canCreate && (
            <Button onClick={() => { setForm({ fromStoreId: "", toStoreId: "", transferDate: "", reason: "", notes: "" }); setOpenNew(true); }}>
              <Plus className="size-4" /> New transfer
            </Button>
          )
        }
      />

      <ResponsiveTable
        rows={transfers}
        rowKey={(r) => r.id}
        columns={[
          {
            key: "doc_no",
            label: `${expand("STO")} No.`,
            render: (r) => <span className="font-mono text-sm">{r.doc_no ?? <span className="italic text-muted-foreground">Draft</span>}</span>,
          },
          { key: "state", label: "State", render: (r) => <StatusBadge status={r.state} /> },
          { key: "from_store_name", label: "From store" },
          { key: "to_store_name", label: "To store" },
          {
            key: "transfer_date",
            label: "Date",
            render: (r) => new Date(r.transfer_date).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }),
          },
          { key: "reason", label: "Reason", render: (r) => r.reason ?? "—" },
        ]}
        actions={(r) => (
          <Button size="sm" variant="ghost" onClick={() => router.push(`/registers/inventory/transfers/${r.id}`)}>
            Open <ChevronRight className="size-3" />
          </Button>
        )}
        empty="No transfers yet."
      />

      <FormDialog
        open={openNew}
        onOpenChange={setOpenNew}
        title="New store transfer"
        description="Move stock from one store to another. Add the items and quantities after creating the transfer, then post it."
        submitLabel="Create transfer"
        disabled={!formOk}
        onSubmit={async () => {
          const created = await api.post<{ id: string }>("/inventory/transfers", {
            fromStoreId: form.fromStoreId,
            toStoreId: form.toStoreId,
            transferDate: form.transferDate || undefined,
            reason: form.reason || null,
            notes: form.notes || null,
          });
          toast.success("Transfer created. Add items then post.");
          qc.invalidateQueries({ queryKey: ["inventory-transfers"] });
          router.push(`/registers/inventory/transfers/${created.id}`);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="From store" htmlFor="sto-from" required>
            <SimpleSelect
              id="sto-from"
              value={form.fromStoreId}
              onChange={(v) => setForm({ ...form, fromStoreId: v })}
              options={stores.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` }))}
              placeholder="Choose source store…"
            />
          </Field>
          <Field label="To store" htmlFor="sto-to" required>
            <SimpleSelect
              id="sto-to"
              value={form.toStoreId}
              onChange={(v) => setForm({ ...form, toStoreId: v })}
              options={stores.filter((s) => s.id !== form.fromStoreId).map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` }))}
              placeholder="Choose destination store…"
            />
          </Field>
          <Field label="Transfer date" htmlFor="sto-date">
            <Input id="sto-date" type="date" value={form.transferDate} onChange={(e) => setForm({ ...form, transferDate: e.target.value })} />
          </Field>
          <Field label="Reason" htmlFor="sto-reason">
            <Input id="sto-reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="e.g. Monthly top-up" />
          </Field>
        </div>
      </FormDialog>
    </>
  );
}
