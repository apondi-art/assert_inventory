"use client";

import { Plus, Upload, BarChart2 } from "lucide-react";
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

interface ReceivableRow {
  id: string;
  debtor_name: string;
  invoice_ref?: string;
  due_date?: string;
  amount: string;
  amount_received: string;
  state: string;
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

export default function ReceivablesListPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({ debtorName: "", invoiceRef: "", invoiceDate: "", dueDate: "", amount: "", notes: "" });

  const q = useQuery<ReceivableRow[]>({
    queryKey: ["finance-receivables"],
    queryFn: () => api.get("/finance/receivables"),
    staleTime: 15_000,
  });

  const canCreate = can("registers.financial.create");
  const canImport = can("imports.batch.create") && canCreate;
  const canExport = can("reporting.dataset.export");
  const rows = q.data ?? [];
  const formOk = form.debtorName.trim().length >= 2 && Number(form.amount) > 0;

  return (
    <>
      <PageHeader
        title="Accounts Receivable"
        description="Money owed to the county by debtors."
        actions={
          <div className="flex flex-wrap gap-2">
            {canExport && (
              <Button variant="outline" size="sm" onClick={() => router.push("/reports/receivables")}>
                <BarChart2 className="size-4" /> Export
              </Button>
            )}
            {canImport && (
              <Button variant="outline" size="sm" onClick={() => router.push("/admin/imports")}>
                <Upload className="size-4" /> Import
              </Button>
            )}
            {canCreate && (
              <Button onClick={() => { setForm({ debtorName: "", invoiceRef: "", invoiceDate: "", dueDate: "", amount: "", notes: "" }); setOpenNew(true); }}>
                <Plus className="size-4" /> New Receivable
              </Button>
            )}
          </div>
        }
      />

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "debtor_name", label: "Debtor" },
          { key: "invoice_ref", label: "Invoice ref", render: (r) => r.invoice_ref ?? "—" },
          {
            key: "due_date",
            label: "Due date",
            render: (r) => r.due_date ? new Date(r.due_date).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—",
          },
          { key: "amount", label: "Invoice (KES)", align: "right", render: (r) => fmt(r.amount) },
          { key: "balance", label: "Outstanding (KES)", align: "right", render: (r) => fmt(Number(r.amount) - Number(r.amount_received)) },
          {
            key: "state",
            label: "State",
            render: (r) => (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[r.state] ?? "bg-muted text-muted-foreground"}`}>
                {r.state.replace("_", " ")}
              </span>
            ),
          },
        ]}
        onRowClick={(r) => router.push(`/registers/finance/receivables/${r.id}`)}
        empty="No receivables recorded yet."
      />

      <FormDialog
        open={openNew}
        onOpenChange={setOpenNew}
        title="New Receivable"
        description="Record money owed to the county."
        submitLabel="Create Receivable"
        disabled={!formOk}
        onSubmit={async () => {
          const created = await api.post<{ id: string }>("/finance/receivables", {
            debtorName: form.debtorName,
            invoiceRef: form.invoiceRef || null,
            invoiceDate: form.invoiceDate || null,
            dueDate: form.dueDate || null,
            amount: Number(form.amount),
            notes: form.notes || null,
          });
          toast.success("Receivable created.");
          qc.invalidateQueries({ queryKey: ["finance-receivables"] });
          router.push(`/registers/finance/receivables/${created.id}`);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Debtor name" htmlFor="rec-debtor" required>
            <Input id="rec-debtor" value={form.debtorName} onChange={(e) => setForm({ ...form, debtorName: e.target.value })} placeholder="e.g. County Contractor" />
          </Field>
          <Field label="Invoice ref" htmlFor="rec-inv-ref">
            <Input id="rec-inv-ref" value={form.invoiceRef} onChange={(e) => setForm({ ...form, invoiceRef: e.target.value })} placeholder="e.g. INV-2026-001" />
          </Field>
          <Field label="Invoice date" htmlFor="rec-inv-date">
            <Input id="rec-inv-date" type="date" value={form.invoiceDate} onChange={(e) => setForm({ ...form, invoiceDate: e.target.value })} />
          </Field>
          <Field label="Due date" htmlFor="rec-due">
            <Input id="rec-due" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          </Field>
          <Field label="Amount (KES)" htmlFor="rec-amount" required>
            <Input id="rec-amount" type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" />
          </Field>
        </div>
        <Field label="Notes" htmlFor="rec-notes">
          <Input id="rec-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
    </>
  );
}
