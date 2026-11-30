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

interface LeasePayment {
  id: string;
  payment_no: number;
  due_date: string;
  amount: string;
  state: string;
  paid_on?: string;
  payment_ref?: string;
  notes?: string;
}

interface LeaseDetail {
  id: string;
  doc_no?: string;
  state: string;
  lease_type: string;
  asset_id?: string;
  owner_unit_name?: string | null;
  lessor_name?: string;
  lessee_name?: string;
  start_date: string;
  end_date?: string;
  annual_rent?: string;
  description: string;
  notes?: string;
  payments: LeasePayment[];
}

const STATE_BADGE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  submitted: "bg-blue-100 text-blue-800",
  in_approval: "bg-amber-100 text-amber-800",
  approved: "bg-green-100 text-green-800",
  posted: "bg-green-100 text-green-800",
  returned: "bg-orange-100 text-orange-800",
  rejected: "bg-red-100 text-red-800",
  cancelled: "bg-muted text-muted-foreground",
};

const PMT_BADGE: Record<string, string> = {
  pending: "bg-blue-100 text-blue-800",
  paid: "bg-green-100 text-green-800",
  overdue: "bg-red-100 text-red-800",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function LeaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openRecord, setOpenRecord] = useState(false);
  const [selectedPaymentId, setSelectedPaymentId] = useState<string>("");
  const [pForm, setPForm] = useState({ paidOn: "", paymentRef: "", notes: "" });

  const q = useQuery<LeaseDetail>({
    queryKey: ["legal-lease", id],
    queryFn: () => api.get(`/legal/leases/${id}`),
    staleTime: 15_000,
  });

  const lease = q.data;
  const canCreate = can("registers.legal.create");

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!lease) return <div className="p-8 text-destructive">Lease not found.</div>;

  const openRecordDialog = (paymentId: string) => {
    setSelectedPaymentId(paymentId);
    setPForm({ paidOn: "", paymentRef: "", notes: "" });
    setOpenRecord(true);
  };

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/legal/leases" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Lease Register
        </Link>
      </div>

      <PageHeader
        title={lease.description}
        description={`${lease.doc_no ?? "DRAFT"} · ${lease.lease_type === "in" ? "Lease-in" : "Lease-out"}`}
        actions={
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${STATE_BADGE[lease.state] ?? "bg-muted text-muted-foreground"}`}>
              {lease.state.replace(/_/g, " ")}
            </span>
            {canCreate && (
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await api.post(`/legal/leases/${id}/payment-schedule`, {});
                    toast.success("Payment schedule generated.");
                    qc.invalidateQueries({ queryKey: ["legal-lease", id] });
                  } catch (e) {
                    toast.error(errorMessage(e));
                  }
                }}
              >
                Generate schedule
              </Button>
            )}
          </div>
        }
      />

      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div><div className="text-xs text-muted-foreground">LSE no.</div><div className="font-medium">{lease.doc_no ?? "DRAFT"}</div></div>
        <div><div className="text-xs text-muted-foreground">Type</div><div className="capitalize">{lease.lease_type === "in" ? "Lease-in" : "Lease-out"}</div></div>
        <div><div className="text-xs text-muted-foreground">Department</div><div>{lease.owner_unit_name ?? "—"}</div></div>
        <div><div className="text-xs text-muted-foreground">Lessor</div><div>{lease.lessor_name ?? "—"}</div></div>
        <div><div className="text-xs text-muted-foreground">Lessee</div><div>{lease.lessee_name ?? "—"}</div></div>
        <div><div className="text-xs text-muted-foreground">Start date</div><div>{fmtDate(lease.start_date)}</div></div>
        <div><div className="text-xs text-muted-foreground">End date</div><div>{fmtDate(lease.end_date)}</div></div>
        <div><div className="text-xs text-muted-foreground">Annual rent (KES)</div><div className="font-semibold">{lease.annual_rent ? fmt(lease.annual_rent) : "—"}</div></div>
        {lease.notes && <div className="col-span-2 sm:col-span-4"><div className="text-xs text-muted-foreground">Notes</div><div>{lease.notes}</div></div>}
      </div>

      <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wide">Payment Schedule</h2>

      <ResponsiveTable
        rows={lease.payments}
        rowKey={(r) => r.id}
        columns={[
          { key: "payment_no", label: "#", render: (r) => r.payment_no },
          { key: "due_date", label: "Due date", render: (r) => fmtDate(r.due_date) },
          { key: "amount", label: "Amount (KES)", align: "right", render: (r) => fmt(r.amount) },
          {
            key: "state",
            label: "State",
            render: (r) => (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${PMT_BADGE[r.state] ?? "bg-muted text-muted-foreground"}`}>
                {r.state}
              </span>
            ),
          },
          { key: "paid_on", label: "Paid on", render: (r) => fmtDate(r.paid_on) },
          { key: "payment_ref", label: "Ref", render: (r) => r.payment_ref ?? "—" },
        ]}
        actions={(r) =>
          canCreate && (r.state === "pending" || r.state === "overdue") ? (
            <Button size="sm" variant="outline" onClick={() => openRecordDialog(r.id)}>
              Record payment
            </Button>
          ) : null
        }
        empty="No payment schedule generated yet. Use the Generate schedule button above."
      />

      <FormDialog
        open={openRecord}
        onOpenChange={setOpenRecord}
        title="Record Lease Payment"
        description="Record receipt of this lease payment."
        submitLabel="Save Payment"
        disabled={!pForm.paidOn}
        onSubmit={async () => {
          try {
            await api.post(`/legal/leases/${id}/payments/${selectedPaymentId}/record`, {
              paidOn: pForm.paidOn,
              paymentRef: pForm.paymentRef || null,
              notes: pForm.notes || null,
            });
            toast.success("Payment recorded.");
            qc.invalidateQueries({ queryKey: ["legal-lease", id] });
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Paid on" htmlFor="pmt-paid-on" required>
            <Input id="pmt-paid-on" type="date" value={pForm.paidOn} onChange={(e) => setPForm({ ...pForm, paidOn: e.target.value })} />
          </Field>
          <Field label="Payment ref" htmlFor="pmt-ref">
            <Input id="pmt-ref" value={pForm.paymentRef} onChange={(e) => setPForm({ ...pForm, paymentRef: e.target.value })} placeholder="e.g. EFT-00123" />
          </Field>
        </div>
        <Field label="Notes" htmlFor="pmt-notes">
          <Input id="pmt-notes" value={pForm.notes} onChange={(e) => setPForm({ ...pForm, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
      <RecordAttachments ownerType="assets.lease" ownerId={id} attach={["registers.legal.create", "assets.registration.create"]} hint="Lease agreement, renewals." className="mt-6 rounded-xl border bg-card p-5" />
    </>
  );
}
