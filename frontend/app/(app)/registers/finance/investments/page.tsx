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
import { useAuth } from "@/components/providers/providers";

interface InvestmentRow {
  id: string;
  investment_type: string;
  institution: string;
  amount: string;
  rate_pct: string;
  start_date: string;
  maturity_date: string;
  expected_interest?: string;
  state: string;
}

const STATE_BADGE: Record<string, string> = {
  active: "bg-green-100 text-green-800",
  matured: "bg-blue-100 text-blue-800",
  rolled_over: "bg-amber-100 text-amber-800",
  withdrawn: "bg-muted text-muted-foreground",
};

const TYPE_LABELS: Record<string, string> = {
  fixed_deposit: "Fixed Deposit",
  t_bill: "T-Bill",
  bond: "Bond",
  money_market: "Money Market",
  other: "Other",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

export default function InvestmentsListPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({ investmentType: "fixed_deposit", institution: "", amount: "", ratePct: "", startDate: "", maturityDate: "", notes: "" });

  const q = useQuery<InvestmentRow[]>({
    queryKey: ["finance-investments"],
    queryFn: () => api.get("/finance/investments"),
    staleTime: 15_000,
  });

  const canCreate = can("registers.financial.create");
  const rows = q.data ?? [];
  const formOk = form.institution.trim().length >= 2 && Number(form.amount) > 0 && form.startDate && form.maturityDate;

  return (
    <>
      <PageHeader
        title="Investments"
        description="County investments including fixed deposits, T-bills, bonds and money market placements."
        actions={
          canCreate && (
            <Button onClick={() => { setForm({ investmentType: "fixed_deposit", institution: "", amount: "", ratePct: "", startDate: "", maturityDate: "", notes: "" }); setOpenNew(true); }}>
              <Plus className="size-4" /> New Investment
            </Button>
          )
        }
      />

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "investment_type", label: "Type", render: (r) => TYPE_LABELS[r.investment_type] ?? r.investment_type },
          { key: "institution", label: "Institution" },
          { key: "amount", label: "Principal (KES)", align: "right", render: (r) => fmt(r.amount) },
          { key: "rate_pct", label: "Rate %", align: "right", render: (r) => `${Number(r.rate_pct).toFixed(2)}%` },
          {
            key: "maturity_date",
            label: "Maturity",
            render: (r) => new Date(r.maturity_date).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }),
          },
          {
            key: "state", label: "State",
            render: (r) => (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[r.state] ?? "bg-muted text-muted-foreground"}`}>
                {r.state.replace("_", " ")}
              </span>
            ),
          },
        ]}
        actions={(r) => (
          <Button size="sm" variant="ghost" onClick={() => router.push(`/registers/finance/investments/${r.id}`)}>
            Open <ChevronRight className="size-3" />
          </Button>
        )}
        empty="No investments recorded yet."
      />

      <FormDialog open={openNew} onOpenChange={setOpenNew} title="New Investment"
        description="Record a new county investment placement." submitLabel="Create Investment" disabled={!formOk}
        onSubmit={async () => {
          const created = await api.post<{ id: string }>("/finance/investments", {
            investmentType: form.investmentType, institution: form.institution,
            amount: Number(form.amount), ratePct: Number(form.ratePct),
            startDate: form.startDate, maturityDate: form.maturityDate, notes: form.notes || null,
          });
          toast.success("Investment created.");
          qc.invalidateQueries({ queryKey: ["finance-investments"] });
          router.push(`/registers/finance/investments/${created.id}`);
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type" htmlFor="inv-type" required>
            <SimpleSelect id="inv-type" value={form.investmentType} onChange={(v) => setForm({ ...form, investmentType: v })}
              options={[
                { value: "fixed_deposit", label: "Fixed Deposit" },
                { value: "t_bill", label: "T-Bill" },
                { value: "bond", label: "Bond" },
                { value: "money_market", label: "Money Market" },
                { value: "other", label: "Other" },
              ]} />
          </Field>
          <Field label="Institution" htmlFor="inv-inst" required>
            <Input id="inv-inst" value={form.institution} onChange={(e) => setForm({ ...form, institution: e.target.value })} placeholder="e.g. KCB Bank" />
          </Field>
          <Field label="Principal amount (KES)" htmlFor="inv-amount" required>
            <Input id="inv-amount" type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Interest rate (%)" htmlFor="inv-rate" required>
            <Input id="inv-rate" type="number" min="0" step="0.01" value={form.ratePct} onChange={(e) => setForm({ ...form, ratePct: e.target.value })} placeholder="e.g. 7.50" />
          </Field>
          <Field label="Start date" htmlFor="inv-start" required>
            <Input id="inv-start" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          </Field>
          <Field label="Maturity date" htmlFor="inv-maturity" required>
            <Input id="inv-maturity" type="date" value={form.maturityDate} onChange={(e) => setForm({ ...form, maturityDate: e.target.value })} />
          </Field>
        </div>
        <Field label="Notes" htmlFor="inv-notes">
          <Input id="inv-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
    </>
  );
}
