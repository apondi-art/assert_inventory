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
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { api } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";

interface FloatRow {
  id: string;
  float_name: string;
  float_amount: string;
  custodian_name?: string;
  state: string;
  owner_unit_name?: string;
}

const STATE_BADGE: Record<string, string> = {
  active: "bg-green-100 text-green-800",
  closed: "bg-muted text-muted-foreground",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

export default function CashFloatsListPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({ floatName: "", floatAmount: "", custodianName: "", notes: "" });

  const q = useQuery<FloatRow[]>({
    queryKey: ["finance-cash-floats"],
    queryFn: () => api.get("/finance/cash-floats"),
    staleTime: 15_000,
  });

  const canCreate = can("registers.financial.create");
  const rows = q.data ?? [];
  const formOk = form.floatName.trim().length >= 2 && Number(form.floatAmount) > 0;

  return (
    <>
      <PageHeader
        title="Cash Floats"
        description="Petty cash floats held by departmental custodians."
        actions={
          canCreate && (
            <Button onClick={() => { setForm({ floatName: "", floatAmount: "", custodianName: "", notes: "" }); setOpenNew(true); }}>
              <Plus className="size-4" /> New Float
            </Button>
          )
        }
      />

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "float_name", label: "Float name" },
          { key: "custodian_name", label: "Custodian", render: (r) => r.custodian_name ?? "—" },
          { key: "float_amount", label: "Float amount (KES)", align: "right", render: (r) => fmt(r.float_amount) },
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
        actions={(r) => (
          <Button size="sm" variant="ghost" onClick={() => router.push(`/registers/finance/cash-floats/${r.id}`)}>
            Open <ChevronRight className="size-3" />
          </Button>
        )}
        empty="No cash floats recorded yet."
      />

      <FormDialog
        open={openNew}
        onOpenChange={setOpenNew}
        title="New Cash Float"
        description="Create a new petty cash float."
        submitLabel="Create Float"
        disabled={!formOk}
        onSubmit={async () => {
          const created = await api.post<{ id: string }>("/finance/cash-floats", {
            floatName: form.floatName,
            floatAmount: Number(form.floatAmount),
            custodianName: form.custodianName || null,
            notes: form.notes || null,
          });
          toast.success("Float created.");
          qc.invalidateQueries({ queryKey: ["finance-cash-floats"] });
          router.push(`/registers/finance/cash-floats/${created.id}`);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Float name" htmlFor="cf-name" required>
            <Input id="cf-name" value={form.floatName} onChange={(e) => setForm({ ...form, floatName: e.target.value })} placeholder="e.g. Registry Petty Cash" />
          </Field>
          <Field label="Float amount (KES)" htmlFor="cf-amount" required>
            <Input id="cf-amount" type="number" min="0.01" step="0.01" value={form.floatAmount} onChange={(e) => setForm({ ...form, floatAmount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Custodian name" htmlFor="cf-custodian">
            <Input id="cf-custodian" value={form.custodianName} onChange={(e) => setForm({ ...form, custodianName: e.target.value })} placeholder="e.g. Jane Otieno" />
          </Field>
        </div>
        <Field label="Notes" htmlFor="cf-notes">
          <Input id="cf-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
    </>
  );
}
