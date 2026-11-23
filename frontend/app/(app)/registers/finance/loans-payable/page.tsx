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

interface LoanRow {
  id: string;
  lender_name: string;
  loan_ref?: string;
  amount: string;
  rate_pct: string;
  start_date: string;
  end_date?: string;
  total_repaid: string;
  state: string;
}

const STATE_BADGE: Record<string, string> = {
  active: "bg-blue-100 text-blue-800",
  fully_repaid: "bg-green-100 text-green-800",
  defaulted: "bg-red-100 text-red-800",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

export default function LoansPayableListPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({ lenderName: "", loanRef: "", amount: "", ratePct: "0", startDate: "", endDate: "", notes: "" });

  const q = useQuery<LoanRow[]>({
    queryKey: ["finance-loans-payable"],
    queryFn: () => api.get("/finance/loans-payable"),
    staleTime: 15_000,
  });

  const canCreate = can("registers.financial.create");
  const rows = q.data ?? [];
  const formOk = form.lenderName.trim().length >= 2 && Number(form.amount) > 0 && !!form.startDate;

  return (
    <>
      <PageHeader
        title="Loans Payable"
        description="Money borrowed by the county from lenders."
        actions={
          canCreate && (
            <Button onClick={() => { setForm({ lenderName: "", loanRef: "", amount: "", ratePct: "0", startDate: "", endDate: "", notes: "" }); setOpenNew(true); }}>
              <Plus className="size-4" /> New Loan
            </Button>
          )
        }
      />

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "lender_name", label: "Lender" },
          { key: "loan_ref", label: "Loan ref", render: (r) => r.loan_ref ?? "—" },
          { key: "amount", label: "Principal (KES)", align: "right", render: (r) => fmt(r.amount) },
          { key: "outstanding", label: "Outstanding (KES)", align: "right", render: (r) => fmt(Number(r.amount) - Number(r.total_repaid)) },
          {
            key: "end_date", label: "End date",
            render: (r) => r.end_date ? new Date(r.end_date).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—",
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
          <Button size="sm" variant="ghost" onClick={() => router.push(`/registers/finance/loans-payable/${r.id}`)}>
            Open <ChevronRight className="size-3" />
          </Button>
        )}
        empty="No loans payable recorded yet."
      />

      <FormDialog open={openNew} onOpenChange={setOpenNew} title="New Loan Payable"
        description="Record a loan borrowed by the county from a lender." submitLabel="Create Loan" disabled={!formOk}
        onSubmit={async () => {
          const created = await api.post<{ id: string }>("/finance/loans-payable", {
            lenderName: form.lenderName, loanRef: form.loanRef || null,
            amount: Number(form.amount), ratePct: Number(form.ratePct),
            startDate: form.startDate, endDate: form.endDate || null, notes: form.notes || null,
          });
          toast.success("Loan created.");
          qc.invalidateQueries({ queryKey: ["finance-loans-payable"] });
          router.push(`/registers/finance/loans-payable/${created.id}`);
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Lender name" htmlFor="lp-lender" required>
            <Input id="lp-lender" value={form.lenderName} onChange={(e) => setForm({ ...form, lenderName: e.target.value })} placeholder="e.g. National Treasury" />
          </Field>
          <Field label="Loan ref" htmlFor="lp-ref">
            <Input id="lp-ref" value={form.loanRef} onChange={(e) => setForm({ ...form, loanRef: e.target.value })} placeholder="e.g. LOAN-2026-001" />
          </Field>
          <Field label="Principal amount (KES)" htmlFor="lp-amount" required>
            <Input id="lp-amount" type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Interest rate (%)" htmlFor="lp-rate">
            <Input id="lp-rate" type="number" min="0" step="0.01" value={form.ratePct} onChange={(e) => setForm({ ...form, ratePct: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Start date" htmlFor="lp-start" required>
            <Input id="lp-start" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          </Field>
          <Field label="End date" htmlFor="lp-end">
            <Input id="lp-end" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </Field>
        </div>
        <Field label="Notes" htmlFor="lp-notes">
          <Input id="lp-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
    </>
  );
}
