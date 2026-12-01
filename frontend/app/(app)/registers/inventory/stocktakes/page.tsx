"use client";

import { Plus, BarChart2 } from "lucide-react";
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
interface StocktakeRow {
  id: string;
  doc_no?: string;
  store_name: string;
  count_date: string;
  state: string;
}

export default function StocktakesPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();

  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({ storeId: "", countDate: "", notes: "" });

  const storesQ = useQuery<StoreOption[]>({
    queryKey: ["inventory-stores"],
    queryFn: () => api.get("/inventory/stores"),
    staleTime: 60_000,
  });

  const stksQ = useQuery<StocktakeRow[]>({
    queryKey: ["inventory-stocktakes"],
    queryFn: () => api.get("/inventory/stocktakes"),
    staleTime: 15_000,
  });

  const canCreate = can("inventory.stocktake.create");
  const canExport = can("reporting.dataset.export");
  const stores = storesQ.data ?? [];
  const stocktakes = stksQ.data ?? [];
  const formOk = !!form.storeId;

  return (
    <>
      <PageHeader
        title="Stock-take"
        description="Physical count of items in a store. Variances between counted and system quantities are submitted for approval before balances are corrected."
        actions={
          <div className="flex flex-wrap gap-2">
            {canExport && (
              <Button variant="outline" size="sm" onClick={() => router.push("/reports/stock_takes")}>
                <BarChart2 className="size-4" /> Export
              </Button>
            )}
            {canCreate && (
              <Button onClick={() => { setForm({ storeId: "", countDate: "", notes: "" }); setOpenNew(true); }}>
                <Plus className="size-4" /> New stock-take
              </Button>
            )}
          </div>
        }
      />

      <ResponsiveTable
        rows={stocktakes}
        rowKey={(r) => r.id}
        columns={[
          {
            key: "doc_no",
            label: `${expand("STK")} No.`,
            render: (r) => <span className="font-mono text-sm">{r.doc_no ?? <span className="italic text-muted-foreground">Draft</span>}</span>,
          },
          { key: "state", label: "State", render: (r) => <StatusBadge status={r.state} /> },
          { key: "store_name", label: "Store" },
          {
            key: "count_date",
            label: "Count date",
            render: (r) => new Date(r.count_date).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }),
          },
        ]}
        onRowClick={(r) => router.push(`/registers/inventory/stocktakes/${r.id}`)}
        empty="No stock-takes yet. Open one when you are ready to do a physical count."
      />

      <FormDialog
        open={openNew}
        onOpenChange={setOpenNew}
        title="New stock-take"
        description={`Opening a stock-take snapshots the current system quantities for every variant in the store. You then enter the physically counted quantities, and any variance goes to ${expand("DACO")} for approval.`}
        submitLabel="Open stock-take"
        disabled={!formOk}
        onSubmit={async () => {
          const created = await api.post<{ id: string; lines_created: number }>("/inventory/stocktakes", {
            storeId: form.storeId,
            countDate: form.countDate || undefined,
            notes: form.notes || null,
          });
          toast.success(`Stock-take opened with ${created.lines_created} variant(s) to count.`);
          qc.invalidateQueries({ queryKey: ["inventory-stocktakes"] });
          router.push(`/registers/inventory/stocktakes/${created.id}`);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Store to count" htmlFor="stk-store" required>
            <SimpleSelect
              id="stk-store"
              value={form.storeId}
              onChange={(v) => setForm({ ...form, storeId: v })}
              options={stores.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` }))}
              placeholder="Choose a store…"
            />
          </Field>
          <Field label="Count date" htmlFor="stk-date">
            <Input id="stk-date" type="date" value={form.countDate} onChange={(e) => setForm({ ...form, countDate: e.target.value })} />
          </Field>
          <Field label="Notes" htmlFor="stk-notes" className="sm:col-span-2">
            <Input id="stk-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional — e.g. Annual count Q4 2026" />
          </Field>
        </div>
      </FormDialog>
    </>
  );
}
