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

interface ReceivableDetail {
  id: string;
  debtor_name: string;
  invoice_ref?: string;
  invoice_date?: string;
  due_date?: string;
  amount: string;
  amount_received: string;
  state: string;
  owner_unit_name?: string;
  notes?: string;
  receipts: { id: string; receipt_date: string; amount: string; receipt_ref?: string; notes?: string }[];
}

const STATE_BADGE: Record<string, string> = {
  open: "bg-blue-100 text-blue-800",
  partial: "bg-amber-100 text-amber-800",
  received: "bg-green-100 text-green-800",
  overdue: "bg-red-100 text-red-800",
  written_off: "bg-muted text-muted-foreground",
  disputed: "bg-orange-100 text-orange-800",
  cancelled: "bg-muted text-muted-foreground",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function ReceivableDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openReceipt, setOpenReceipt] = useState(false);
  const [rForm, setRForm] = useState({ amount: "", receiptDate: "", receiptRef: "", notes: "" });

  const q = useQuery<ReceivableDetail>({
    queryKey: ["finance-receivable", id],
    queryFn: () => api.get(`/finance/receivables/${id}`),
    staleTime: 15_000,
  });

  const receivable = q.data;
  const canCreate = can("registers.financial.create");
  const canRecord = receivable && !["received", "cancelled"].includes(receivable.state) && canCreate;

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!receivable) return <div className="p-8 text-destructive">Receivable not found.</div>;

  const balance = Number(receivable.amount) - Number(receivable.amount_received);

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/finance/receivables" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Accounts Receivable
        </Link>
      </div>

      <PageHeader
        title={receivable.debtor_name}
        description={`Invoice ${receivable.invoice_ref ?? "—"} · KES ${fmt(receivable.amount)}`}
        actions={
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[receivable.state] ?? "bg-muted text-muted-foreground"}`}>
              {receivable.state.replace("_", " ")}
            </span>
            {canRecord && (
              <Button onClick={() => { setRForm({ amount: "", receiptDate: "", receiptRef: "", notes: "" }); setOpenReceipt(true); }}>
                Record Receipt
              </Button>
            )}
          </div>
        }
      />

      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div><div className="text-xs text-muted-foreground">Debtor</div><div className="font-medium">{receivable.debtor_name}</div></div>
        <div><div className="text-xs text-muted-foreground">Invoice ref</div><div>{receivable.invoice_ref ?? "—"}</div></div>
        <div><div className="text-xs text-muted-foreground">Invoice date</div><div>{fmtDate(receivable.invoice_date)}</div></div>
        <div><div className="text-xs text-muted-foreground">Due date</div><div>{fmtDate(receivable.due_date)}</div></div>
        <div><div className="text-xs text-muted-foreground">Invoice amount</div><div className="font-semibold">KES {fmt(receivable.amount)}</div></div>
        <div><div className="text-xs text-muted-foreground">Received</div><div>KES {fmt(receivable.amount_received)}</div></div>
        <div><div className="text-xs text-muted-foreground">Outstanding</div><div className={`font-semibold ${balance > 0 ? "text-amber-700" : "text-green-700"}`}>KES {fmt(balance)}</div></div>
        {receivable.owner_unit_name && <div><div className="text-xs text-muted-foreground">Department</div><div>{receivable.owner_unit_name}</div></div>}
        {receivable.notes && <div className="col-span-2 sm:col-span-4"><div className="text-xs text-muted-foreground">Notes</div><div>{receivable.notes}</div></div>}
      </div>

      <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wide">Receipts</h2>

      <ResponsiveTable
        rows={receivable.receipts}
        rowKey={(r) => r.id}
        columns={[
          { key: "receipt_date", label: "Date", render: (r) => fmtDate(r.receipt_date) },
          { key: "amount", label: "Amount (KES)", align: "right", render: (r) => fmt(r.amount) },
          { key: "receipt_ref", label: "Ref", render: (r) => r.receipt_ref ?? "—" },
          { key: "notes", label: "Notes", render: (r) => r.notes ?? "—" },
        ]}
        empty="No receipts recorded yet."
      />

      <FormDialog
        open={openReceipt}
        onOpenChange={setOpenReceipt}
        title="Record Receipt"
        description="Record a payment received from the debtor."
        submitLabel="Save Receipt"
        disabled={!(Number(rForm.amount) > 0)}
        onSubmit={async () => {
          try {
            await api.post(`/finance/receivables/${id}/receipts`, {
              amount: Number(rForm.amount),
              receiptDate: rForm.receiptDate || undefined,
              receiptRef: rForm.receiptRef || null,
              notes: rForm.notes || null,
            });
            toast.success("Receipt recorded.");
            qc.invalidateQueries({ queryKey: ["finance-receivable", id] });
            qc.invalidateQueries({ queryKey: ["finance-receivables"] });
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (KES)" htmlFor="rec-amt" required>
            <Input id="rec-amt" type="number" min="0.01" step="0.01" value={rForm.amount} onChange={(e) => setRForm({ ...rForm, amount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Receipt date" htmlFor="rec-date">
            <Input id="rec-date" type="date" value={rForm.receiptDate} onChange={(e) => setRForm({ ...rForm, receiptDate: e.target.value })} />
          </Field>
          <Field label="Receipt ref" htmlFor="rec-ref">
            <Input id="rec-ref" value={rForm.receiptRef} onChange={(e) => setRForm({ ...rForm, receiptRef: e.target.value })} placeholder="e.g. RCP-00123" />
          </Field>
        </div>
        <Field label="Notes" htmlFor="rec-notes">
          <Input id="rec-notes" value={rForm.notes} onChange={(e) => setRForm({ ...rForm, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
      <RecordAttachments ownerType="finance.receivable" ownerId={id} attach={["registers.financial.create"]} hint="Invoices, demand letters, receipts." className="mt-6 rounded-xl border bg-card p-5" />
    </>
  );
}
