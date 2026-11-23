"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/patterns/page-header";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { SimpleSelect } from "@/components/ui/simple-select";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";

interface ContingentRow {
  id: string;
  description: string;
  counterparty?: string;
  estimated_amount: string;
  probability: string;
  expected_payment_date?: string;
  state: string;
}

const STATE_BADGE: Record<string, string> = {
  open: "bg-blue-100 text-blue-800",
  crystallised: "bg-red-100 text-red-800",
  closed: "bg-green-100 text-green-800",
  lapsed: "bg-muted text-muted-foreground",
};

const PROB_BADGE: Record<string, string> = {
  probable: "bg-red-100 text-red-800",
  possible: "bg-amber-100 text-amber-800",
  remote: "bg-muted text-muted-foreground",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

export default function ContingentLiabilitiesPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);
  const [crystalliseId, setCrystalliseId] = useState<string | null>(null);
  const [form, setForm] = useState({ description: "", counterparty: "", estimatedAmount: "", probability: "possible", expectedPaymentDate: "", notes: "" });

  const q = useQuery<ContingentRow[]>({
    queryKey: ["finance-contingent-liabilities"],
    queryFn: () => api.get("/finance/contingent-liabilities"),
    staleTime: 15_000,
  });

  const canCreate = can("registers.financial.create");
  const rows = q.data ?? [];
  const formOk = form.description.trim().length >= 2 && Number(form.estimatedAmount) > 0;

  return (
    <>
      <PageHeader
        title="Contingent Liabilities"
        description="Potential future obligations subject to uncertain future events."
        actions={
          canCreate && (
            <Button onClick={() => { setForm({ description: "", counterparty: "", estimatedAmount: "", probability: "possible", expectedPaymentDate: "", notes: "" }); setOpenNew(true); }}>
              <Plus className="size-4" /> New Liability
            </Button>
          )
        }
      />

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "description", label: "Description" },
          { key: "counterparty", label: "Counterparty", render: (r) => r.counterparty ?? "—" },
          { key: "estimated_amount", label: "Estimated (KES)", align: "right", render: (r) => fmt(r.estimated_amount) },
          {
            key: "probability", label: "Probability",
            render: (r) => (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${PROB_BADGE[r.probability] ?? "bg-muted text-muted-foreground"}`}>
                {r.probability}
              </span>
            ),
          },
          {
            key: "expected_payment_date", label: "Expected payment",
            render: (r) => r.expected_payment_date ? new Date(r.expected_payment_date).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—",
          },
          {
            key: "state", label: "State",
            render: (r) => (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[r.state] ?? "bg-muted text-muted-foreground"}`}>
                {r.state}
              </span>
            ),
          },
        ]}
        actions={canCreate ? (r) => r.state === "open" ? (
          <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive"
            onClick={async () => {
              setCrystalliseId(r.id);
              try {
                await api.post(`/finance/contingent-liabilities/${r.id}/crystallise`, {});
                toast.success("Crystallised.");
                qc.invalidateQueries({ queryKey: ["finance-contingent-liabilities"] });
              } catch (e) { toast.error(errorMessage(e)); }
              setCrystalliseId(null);
            }}
            disabled={crystalliseId === r.id}>
            Crystallise
          </Button>
        ) : null : undefined}
        empty="No contingent liabilities recorded yet."
      />

      <FormDialog open={openNew} onOpenChange={setOpenNew} title="New Contingent Liability"
        description="Record a potential future obligation." submitLabel="Create" disabled={!formOk}
        onSubmit={async () => {
          await api.post("/finance/contingent-liabilities", {
            description: form.description, counterparty: form.counterparty || null,
            estimatedAmount: Number(form.estimatedAmount), probability: form.probability,
            expectedPaymentDate: form.expectedPaymentDate || null, notes: form.notes || null,
          });
          toast.success("Contingent liability created.");
          qc.invalidateQueries({ queryKey: ["finance-contingent-liabilities"] });
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Counterparty" htmlFor="cl-party">
            <Input id="cl-party" value={form.counterparty} onChange={(e) => setForm({ ...form, counterparty: e.target.value })} placeholder="e.g. Supplier XYZ" />
          </Field>
          <Field label="Estimated amount (KES)" htmlFor="cl-amount" required>
            <Input id="cl-amount" type="number" min="0.01" step="0.01" value={form.estimatedAmount} onChange={(e) => setForm({ ...form, estimatedAmount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Probability" htmlFor="cl-prob">
            <SimpleSelect id="cl-prob" value={form.probability} onChange={(v) => setForm({ ...form, probability: v })}
              options={[{ value: "remote", label: "Remote" }, { value: "possible", label: "Possible" }, { value: "probable", label: "Probable" }]} />
          </Field>
          <Field label="Expected payment date" htmlFor="cl-date">
            <Input id="cl-date" type="date" value={form.expectedPaymentDate} onChange={(e) => setForm({ ...form, expectedPaymentDate: e.target.value })} />
          </Field>
        </div>
        <Field label="Description" htmlFor="cl-desc" required>
          <Input id="cl-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Describe the contingent liability" />
        </Field>
        <Field label="Notes" htmlFor="cl-notes">
          <Input id="cl-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
    </>
  );
}
