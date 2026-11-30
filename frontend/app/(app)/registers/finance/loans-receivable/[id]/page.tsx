"use client";

import { use, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/patterns/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";
import { RecordAttachments } from "@/components/patterns/attachments";

interface LoanDetail {
  id: string;
  borrower_name: string;
  loan_ref?: string;
  amount: string;
  rate_pct: string;
  start_date: string;
  end_date?: string;
  total_repaid: string;
  state: string;
  owner_unit_name?: string;
  notes?: string;
  repayments: { id: string; repayment_date: string; amount: string; receipt_ref?: string; notes?: string }[];
}

const STATE_BADGE: Record<string, string> = {
  active: "bg-blue-100 text-blue-800",
  fully_repaid: "bg-green-100 text-green-800",
  defaulted: "bg-red-100 text-red-800",
  written_off: "bg-muted text-muted-foreground",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function LoanReceivableDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openRepayment, setOpenRepayment] = useState(false);
  const [rForm, setRForm] = useState({ amount: "", repaymentDate: "", receiptRef: "", notes: "" });

  const q = useQuery<LoanDetail>({
    queryKey: ["finance-loan-receivable", id],
    queryFn: () => api.get(`/finance/loans-receivable/${id}`),
    staleTime: 15_000,
  });

  const loan = q.data;
  const canCreate = can("registers.financial.create");
  const canRepay = loan && !["fully_repaid", "written_off"].includes(loan.state) && canCreate;
  const outstanding = loan ? Number(loan.amount) - Number(loan.total_repaid) : 0;

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!loan) return <div className="p-8 text-destructive">Loan not found.</div>;

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/finance/loans-receivable" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Loans Receivable
        </Link>
      </div>

      <PageHeader
        title={loan.borrower_name}
        description={`Loan ref: ${loan.loan_ref ?? "—"} · Principal: KES ${fmt(loan.amount)}`}
        actions={
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[loan.state] ?? "bg-muted text-muted-foreground"}`}>
              {loan.state.replace("_", " ")}
            </span>
            {canRepay && (
              <Button onClick={() => { setRForm({ amount: "", repaymentDate: "", receiptRef: "", notes: "" }); setOpenRepayment(true); }}>
                Record Repayment
              </Button>
            )}
          </div>
        }
      />

      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div><div className="text-xs text-muted-foreground">Borrower</div><div className="font-medium">{loan.borrower_name}</div></div>
        <div><div className="text-xs text-muted-foreground">Loan ref</div><div>{loan.loan_ref ?? "—"}</div></div>
        <div><div className="text-xs text-muted-foreground">Principal</div><div className="font-semibold">KES {fmt(loan.amount)}</div></div>
        <div><div className="text-xs text-muted-foreground">Rate</div><div>{Number(loan.rate_pct).toFixed(2)}%</div></div>
        <div><div className="text-xs text-muted-foreground">Start date</div><div>{fmtDate(loan.start_date)}</div></div>
        <div><div className="text-xs text-muted-foreground">End date</div><div>{fmtDate(loan.end_date)}</div></div>
        <div><div className="text-xs text-muted-foreground">Total repaid</div><div>KES {fmt(loan.total_repaid)}</div></div>
        <div><div className="text-xs text-muted-foreground">Outstanding</div><div className={`font-semibold ${outstanding > 0 ? "text-amber-700" : "text-green-700"}`}>KES {fmt(outstanding)}</div></div>
        {loan.notes && <div className="col-span-2 sm:col-span-4"><div className="text-xs text-muted-foreground">Notes</div><div>{loan.notes}</div></div>}
      </div>

      <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wide">Repayments</h2>
      <ResponsiveTable
        rows={loan.repayments}
        rowKey={(r) => r.id}
        columns={[
          { key: "repayment_date", label: "Date", render: (r) => fmtDate(r.repayment_date) },
          { key: "amount", label: "Amount (KES)", align: "right", render: (r) => fmt(r.amount) },
          { key: "receipt_ref", label: "Receipt ref", render: (r) => r.receipt_ref ?? "—" },
          { key: "notes", label: "Notes", render: (r) => r.notes ?? "—" },
        ]}
        empty="No repayments recorded yet."
      />

      <FormDialog open={openRepayment} onOpenChange={setOpenRepayment} title="Record Repayment"
        description="Record a repayment received from the borrower." submitLabel="Save Repayment"
        disabled={!(Number(rForm.amount) > 0)}
        onSubmit={async () => {
          try {
            await api.post(`/finance/loans-receivable/${id}/repayments`, {
              amount: Number(rForm.amount), repaymentDate: rForm.repaymentDate || undefined,
              receiptRef: rForm.receiptRef || null, notes: rForm.notes || null,
            });
            toast.success("Repayment recorded.");
            qc.invalidateQueries({ queryKey: ["finance-loan-receivable", id] });
            qc.invalidateQueries({ queryKey: ["finance-loans-receivable"] });
          } catch (e) { toast.error(errorMessage(e)); throw e; }
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (KES)" htmlFor="lrr-amount" required>
            <Input id="lrr-amount" type="number" min="0.01" step="0.01" value={rForm.amount} onChange={(e) => setRForm({ ...rForm, amount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Repayment date" htmlFor="lrr-date">
            <Input id="lrr-date" type="date" value={rForm.repaymentDate} onChange={(e) => setRForm({ ...rForm, repaymentDate: e.target.value })} />
          </Field>
          <Field label="Receipt ref" htmlFor="lrr-ref">
            <Input id="lrr-ref" value={rForm.receiptRef} onChange={(e) => setRForm({ ...rForm, receiptRef: e.target.value })} placeholder="e.g. RCP-001" />
          </Field>
        </div>
        <Field label="Notes" htmlFor="lrr-notes">
          <Input id="lrr-notes" value={rForm.notes} onChange={(e) => setRForm({ ...rForm, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
      <RecordAttachments ownerType="finance.loan_receivable" ownerId={id} attach={["registers.financial.create"]} hint="Loan agreement, repayment schedules." className="mt-6 rounded-xl border bg-card p-5" />
    </>
  );
}
