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

interface FloatDetail {
  id: string;
  float_name: string;
  float_amount: string;
  custodian_name?: string;
  state: string;
  owner_unit_name?: string;
  notes?: string;
  balance: string;
  payments: { id: string; payment_date: string; payee: string; amount: string; purpose: string; receipt_ref?: string }[];
  counts: { id: string; count_date: string; counted_amount: string; variance?: string; state: string }[];
}

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function CashFloatDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openPayment, setOpenPayment] = useState(false);
  const [openCount, setOpenCount] = useState(false);
  const [pForm, setPForm] = useState({ payee: "", amount: "", purpose: "", receiptRef: "", notes: "" });
  const [cForm, setCForm] = useState({ countedAmount: "", notes: "" });

  const q = useQuery<FloatDetail>({
    queryKey: ["finance-cash-float", id],
    queryFn: () => api.get(`/finance/cash-floats/${id}`),
    staleTime: 15_000,
  });

  const float_ = q.data;
  const canCreate = can("registers.financial.create");
  const isActive = float_?.state === "active";

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!float_) return <div className="p-8 text-destructive">Cash float not found.</div>;

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/finance/cash-floats" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Cash Floats
        </Link>
      </div>

      <PageHeader
        title={float_.float_name}
        description={`Float amount: KES ${fmt(float_.float_amount)} · Balance: KES ${fmt(float_.balance)}`}
        actions={
          <div className="flex gap-2">
            {isActive && canCreate && (
              <>
                <Button variant="outline" onClick={() => { setPForm({ payee: "", amount: "", purpose: "", receiptRef: "", notes: "" }); setOpenPayment(true); }}>
                  Record Payment
                </Button>
                <Button variant="outline" onClick={() => { setCForm({ countedAmount: "", notes: "" }); setOpenCount(true); }}>
                  Record Count
                </Button>
              </>
            )}
          </div>
        }
      />

      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div><div className="text-xs text-muted-foreground">Float amount</div><div className="font-semibold">KES {fmt(float_.float_amount)}</div></div>
        <div><div className="text-xs text-muted-foreground">Current balance</div><div className="font-semibold text-amber-700">KES {fmt(float_.balance)}</div></div>
        <div><div className="text-xs text-muted-foreground">Custodian</div><div>{float_.custodian_name ?? "—"}</div></div>
        {float_.owner_unit_name && <div><div className="text-xs text-muted-foreground">Department</div><div>{float_.owner_unit_name}</div></div>}
        {float_.notes && <div className="col-span-2 sm:col-span-4"><div className="text-xs text-muted-foreground">Notes</div><div>{float_.notes}</div></div>}
      </div>

      <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wide">Payments</h2>
      <ResponsiveTable
        rows={float_.payments}
        rowKey={(r) => r.id}
        columns={[
          { key: "payment_date", label: "Date", render: (r) => fmtDate(r.payment_date) },
          { key: "payee", label: "Payee" },
          { key: "purpose", label: "Purpose" },
          { key: "amount", label: "Amount (KES)", align: "right", render: (r) => fmt(r.amount) },
          { key: "receipt_ref", label: "Receipt ref", render: (r) => r.receipt_ref ?? "—" },
        ]}
        empty="No payments from this float yet."
      />

      <h2 className="mb-3 mt-6 text-sm font-semibold text-muted-foreground uppercase tracking-wide">Cash Counts</h2>
      <ResponsiveTable
        rows={float_.counts}
        rowKey={(r) => r.id}
        columns={[
          { key: "count_date", label: "Date", render: (r) => fmtDate(r.count_date) },
          { key: "counted_amount", label: "Counted (KES)", align: "right", render: (r) => fmt(r.counted_amount) },
          { key: "variance", label: "Variance (KES)", align: "right", render: (r) => r.variance ? fmt(r.variance) : "—" },
          {
            key: "state", label: "State",
            render: (r) => (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${r.state === "approved" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>
                {r.state}
              </span>
            ),
          },
        ]}
        empty="No counts recorded yet."
      />

      <FormDialog open={openPayment} onOpenChange={setOpenPayment} title="Record Cash Payment"
        description="Record a payment made from this float." submitLabel="Save Payment"
        disabled={!pForm.payee || !(Number(pForm.amount) > 0) || !pForm.purpose}
        onSubmit={async () => {
          try {
            await api.post(`/finance/cash-floats/${id}/payments`, {
              payee: pForm.payee, amount: Number(pForm.amount), purpose: pForm.purpose,
              receiptRef: pForm.receiptRef || null, notes: pForm.notes || null,
            });
            toast.success("Payment recorded.");
            qc.invalidateQueries({ queryKey: ["finance-cash-float", id] });
          } catch (e) { toast.error(errorMessage(e)); throw e; }
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Payee" htmlFor="cfp-payee" required>
            <Input id="cfp-payee" value={pForm.payee} onChange={(e) => setPForm({ ...pForm, payee: e.target.value })} placeholder="Name of recipient" />
          </Field>
          <Field label="Amount (KES)" htmlFor="cfp-amount" required>
            <Input id="cfp-amount" type="number" min="0.01" step="0.01" value={pForm.amount} onChange={(e) => setPForm({ ...pForm, amount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Purpose" htmlFor="cfp-purpose" required>
            <Input id="cfp-purpose" value={pForm.purpose} onChange={(e) => setPForm({ ...pForm, purpose: e.target.value })} placeholder="e.g. Stationery purchase" />
          </Field>
          <Field label="Receipt ref" htmlFor="cfp-ref">
            <Input id="cfp-ref" value={pForm.receiptRef} onChange={(e) => setPForm({ ...pForm, receiptRef: e.target.value })} placeholder="e.g. RCP-001" />
          </Field>
        </div>
      </FormDialog>

      <FormDialog open={openCount} onOpenChange={setOpenCount} title="Record Cash Count"
        description="Record the physical count of cash in the float." submitLabel="Save Count"
        disabled={pForm.amount === "" && cForm.countedAmount === ""}
        onSubmit={async () => {
          try {
            await api.post(`/finance/cash-floats/${id}/counts`, {
              countedAmount: Number(cForm.countedAmount),
              notes: cForm.notes || null,
            });
            toast.success("Count recorded.");
            qc.invalidateQueries({ queryKey: ["finance-cash-float", id] });
          } catch (e) { toast.error(errorMessage(e)); throw e; }
        }}>
        <Field label="Counted amount (KES)" htmlFor="cfc-amount" required>
          <Input id="cfc-amount" type="number" min="0" step="0.01" value={cForm.countedAmount} onChange={(e) => setCForm({ ...cForm, countedAmount: e.target.value })} placeholder="0.00" />
        </Field>
        <Field label="Notes" htmlFor="cfc-notes">
          <Input id="cfc-notes" value={cForm.notes} onChange={(e) => setCForm({ ...cForm, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
      <RecordAttachments ownerType="finance.cash_float" ownerId={id} attach={["registers.financial.create"]} hint="Cash count sheets, receipts." className="mt-6 rounded-xl border bg-card p-5" />
    </>
  );
}
