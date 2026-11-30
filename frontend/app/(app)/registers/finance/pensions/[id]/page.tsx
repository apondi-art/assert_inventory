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

interface PensionDetail {
  id: string;
  staff_name: string;
  staff_no?: string;
  id_no?: string;
  monthly_pension: string;
  total_paid: string;
  state: string;
  owner_unit_name?: string;
  notes?: string;
  payments: { id: string; payment_date: string; amount: string; period_month?: string; payment_ref?: string; notes?: string }[];
}

const STATE_BADGE: Record<string, string> = {
  active: "bg-green-100 text-green-800",
  suspended: "bg-amber-100 text-amber-800",
  deceased: "bg-muted text-muted-foreground",
  closed: "bg-muted text-muted-foreground",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function PensionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openPayment, setOpenPayment] = useState(false);
  const [pForm, setPForm] = useState({ amount: "", paymentDate: "", periodMonth: "", paymentRef: "", notes: "" });

  const q = useQuery<PensionDetail>({
    queryKey: ["finance-pension", id],
    queryFn: () => api.get(`/finance/pensions/${id}`),
    staleTime: 15_000,
  });

  const pension = q.data;
  const canCreate = can("registers.financial.create");
  const canPay = pension && !["deceased", "closed"].includes(pension.state) && canCreate;

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!pension) return <div className="p-8 text-destructive">Pension not found.</div>;

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/finance/pensions" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Pensions Payable
        </Link>
      </div>

      <PageHeader
        title={pension.staff_name}
        description={`Monthly pension: KES ${fmt(pension.monthly_pension)}`}
        actions={
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[pension.state] ?? "bg-muted text-muted-foreground"}`}>
              {pension.state}
            </span>
            {canPay && (
              <Button onClick={() => { setPForm({ amount: "", paymentDate: "", periodMonth: "", paymentRef: "", notes: "" }); setOpenPayment(true); }}>
                Record Payment
              </Button>
            )}
          </div>
        }
      />

      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div><div className="text-xs text-muted-foreground">Pensioner</div><div className="font-medium">{pension.staff_name}</div></div>
        <div><div className="text-xs text-muted-foreground">Staff no.</div><div>{pension.staff_no ?? "—"}</div></div>
        <div><div className="text-xs text-muted-foreground">ID no.</div><div>{pension.id_no ?? "—"}</div></div>
        <div><div className="text-xs text-muted-foreground">Monthly pension</div><div className="font-semibold">KES {fmt(pension.monthly_pension)}</div></div>
        <div><div className="text-xs text-muted-foreground">Total paid</div><div>KES {fmt(pension.total_paid)}</div></div>
        {pension.owner_unit_name && <div><div className="text-xs text-muted-foreground">Department</div><div>{pension.owner_unit_name}</div></div>}
        {pension.notes && <div className="col-span-2 sm:col-span-4"><div className="text-xs text-muted-foreground">Notes</div><div>{pension.notes}</div></div>}
      </div>

      <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wide">Payment History</h2>
      <ResponsiveTable
        rows={pension.payments}
        rowKey={(r) => r.id}
        columns={[
          { key: "payment_date", label: "Date", render: (r) => fmtDate(r.payment_date) },
          { key: "period_month", label: "Period", render: (r) => r.period_month ?? "—" },
          { key: "amount", label: "Amount (KES)", align: "right", render: (r) => fmt(r.amount) },
          { key: "payment_ref", label: "Ref", render: (r) => r.payment_ref ?? "—" },
          { key: "notes", label: "Notes", render: (r) => r.notes ?? "—" },
        ]}
        empty="No payments recorded yet."
      />

      <FormDialog open={openPayment} onOpenChange={setOpenPayment} title="Record Pension Payment"
        description="Record a monthly pension payment for this pensioner." submitLabel="Save Payment"
        disabled={!(Number(pForm.amount) > 0)}
        onSubmit={async () => {
          try {
            await api.post(`/finance/pensions/${id}/payments`, {
              amount: Number(pForm.amount), paymentDate: pForm.paymentDate || undefined,
              periodMonth: pForm.periodMonth || null, paymentRef: pForm.paymentRef || null, notes: pForm.notes || null,
            });
            toast.success("Payment recorded.");
            qc.invalidateQueries({ queryKey: ["finance-pension", id] });
            qc.invalidateQueries({ queryKey: ["finance-pensions"] });
          } catch (e) { toast.error(errorMessage(e)); throw e; }
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (KES)" htmlFor="pp-amount" required>
            <Input id="pp-amount" type="number" min="0.01" step="0.01" value={pForm.amount} onChange={(e) => setPForm({ ...pForm, amount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Payment date" htmlFor="pp-date">
            <Input id="pp-date" type="date" value={pForm.paymentDate} onChange={(e) => setPForm({ ...pForm, paymentDate: e.target.value })} />
          </Field>
          <Field label="Period month" htmlFor="pp-period">
            <Input id="pp-period" value={pForm.periodMonth} onChange={(e) => setPForm({ ...pForm, periodMonth: e.target.value })} placeholder="e.g. 2026-07" />
          </Field>
          <Field label="Payment ref" htmlFor="pp-ref">
            <Input id="pp-ref" value={pForm.paymentRef} onChange={(e) => setPForm({ ...pForm, paymentRef: e.target.value })} placeholder="e.g. EFT-00123" />
          </Field>
        </div>
        <Field label="Notes" htmlFor="pp-notes">
          <Input id="pp-notes" value={pForm.notes} onChange={(e) => setPForm({ ...pForm, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
      <RecordAttachments ownerType="finance.pension" ownerId={id} attach={["registers.financial.create"]} hint="Remittance schedules, statements." className="mt-6 rounded-xl border bg-card p-5" />
    </>
  );
}
