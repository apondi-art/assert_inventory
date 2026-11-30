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

interface PayableDetail {
  id: string;
  supplier_name: string;
  invoice_ref?: string;
  invoice_date?: string;
  due_date?: string;
  amount: string;
  amount_paid: string;
  state: string;
  owner_unit_name?: string;
  notes?: string;
  payments: { id: string; payment_date: string; amount: string; payment_ref?: string; notes?: string }[];
}

const STATE_BADGE: Record<string, string> = {
  open: "bg-blue-100 text-blue-800",
  partial: "bg-amber-100 text-amber-800",
  paid: "bg-green-100 text-green-800",
  overdue: "bg-red-100 text-red-800",
  disputed: "bg-orange-100 text-orange-800",
  cancelled: "bg-muted text-muted-foreground",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function PayableDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openPayment, setOpenPayment] = useState(false);
  const [pForm, setPForm] = useState({ amount: "", paymentDate: "", paymentRef: "", notes: "" });

  const q = useQuery<PayableDetail>({
    queryKey: ["finance-payable", id],
    queryFn: () => api.get(`/finance/payables/${id}`),
    staleTime: 15_000,
  });

  const payable = q.data;
  const canCreate = can("registers.financial.create");
  const canPay = payable && !["paid", "cancelled"].includes(payable.state) && canCreate;

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!payable) return <div className="p-8 text-destructive">Payable not found.</div>;

  const balance = Number(payable.amount) - Number(payable.amount_paid);

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/finance/payables" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Accounts Payable
        </Link>
      </div>

      <PageHeader
        title={payable.supplier_name}
        description={`Invoice ${payable.invoice_ref ?? "—"} · KES ${fmt(payable.amount)}`}
        actions={
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[payable.state] ?? "bg-muted text-muted-foreground"}`}>
              {payable.state}
            </span>
            {canPay && (
              <Button onClick={() => { setPForm({ amount: "", paymentDate: "", paymentRef: "", notes: "" }); setOpenPayment(true); }}>
                Record Payment
              </Button>
            )}
          </div>
        }
      />

      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div><div className="text-xs text-muted-foreground">Supplier</div><div className="font-medium">{payable.supplier_name}</div></div>
        <div><div className="text-xs text-muted-foreground">Invoice ref</div><div>{payable.invoice_ref ?? "—"}</div></div>
        <div><div className="text-xs text-muted-foreground">Invoice date</div><div>{fmtDate(payable.invoice_date)}</div></div>
        <div><div className="text-xs text-muted-foreground">Due date</div><div>{fmtDate(payable.due_date)}</div></div>
        <div><div className="text-xs text-muted-foreground">Invoice amount</div><div className="font-semibold">KES {fmt(payable.amount)}</div></div>
        <div><div className="text-xs text-muted-foreground">Amount paid</div><div>KES {fmt(payable.amount_paid)}</div></div>
        <div><div className="text-xs text-muted-foreground">Balance</div><div className={`font-semibold ${balance > 0 ? "text-amber-700" : "text-green-700"}`}>KES {fmt(balance)}</div></div>
        {payable.owner_unit_name && <div><div className="text-xs text-muted-foreground">Department</div><div>{payable.owner_unit_name}</div></div>}
        {payable.notes && <div className="col-span-2 sm:col-span-4"><div className="text-xs text-muted-foreground">Notes</div><div>{payable.notes}</div></div>}
      </div>

      <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wide">Payments</h2>

      <ResponsiveTable
        rows={payable.payments}
        rowKey={(r) => r.id}
        columns={[
          { key: "payment_date", label: "Date", render: (r) => fmtDate(r.payment_date) },
          { key: "amount", label: "Amount (KES)", align: "right", render: (r) => fmt(r.amount) },
          { key: "payment_ref", label: "Ref", render: (r) => r.payment_ref ?? "—" },
          { key: "notes", label: "Notes", render: (r) => r.notes ?? "—" },
        ]}
        empty="No payments recorded yet."
      />

      <FormDialog
        open={openPayment}
        onOpenChange={setOpenPayment}
        title="Record Payment"
        description="Record a payment made against this invoice."
        submitLabel="Save Payment"
        disabled={!(Number(pForm.amount) > 0)}
        onSubmit={async () => {
          try {
            await api.post(`/finance/payables/${id}/payments`, {
              amount: Number(pForm.amount),
              paymentDate: pForm.paymentDate || undefined,
              paymentRef: pForm.paymentRef || null,
              notes: pForm.notes || null,
            });
            toast.success("Payment recorded.");
            qc.invalidateQueries({ queryKey: ["finance-payable", id] });
            qc.invalidateQueries({ queryKey: ["finance-payables"] });
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (KES)" htmlFor="pay-amt" required>
            <Input id="pay-amt" type="number" min="0.01" step="0.01" value={pForm.amount} onChange={(e) => setPForm({ ...pForm, amount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Payment date" htmlFor="pay-date">
            <Input id="pay-date" type="date" value={pForm.paymentDate} onChange={(e) => setPForm({ ...pForm, paymentDate: e.target.value })} />
          </Field>
          <Field label="Payment ref" htmlFor="pay-ref">
            <Input id="pay-ref" value={pForm.paymentRef} onChange={(e) => setPForm({ ...pForm, paymentRef: e.target.value })} placeholder="e.g. EFT-00123" />
          </Field>
        </div>
        <Field label="Notes" htmlFor="pay-notes">
          <Input id="pay-notes" value={pForm.notes} onChange={(e) => setPForm({ ...pForm, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
      <RecordAttachments ownerType="finance.payable" ownerId={id} attach={["registers.financial.create"]} hint="Invoices, LPO, delivery notes." className="mt-6 rounded-xl border bg-card p-5" />
    </>
  );
}
