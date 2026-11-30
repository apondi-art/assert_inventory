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

interface BankAccountDetail {
  id: string;
  account_name: string;
  bank_name: string;
  account_no: string;
  currency: string;
  register_balance: string;
  state: string;
  owner_unit_name?: string;
  notes?: string;
  statements: { id: string; statement_date: string; statement_balance: string; reconciliation_diff?: string; notes?: string }[];
}

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function BankDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openStatement, setOpenStatement] = useState(false);
  const [sForm, setSForm] = useState({ statementDate: "", statementBalance: "", notes: "" });

  const q = useQuery<BankAccountDetail>({
    queryKey: ["finance-bank-account", id],
    queryFn: () => api.get(`/finance/bank-accounts/${id}`),
    staleTime: 15_000,
  });

  const account = q.data;
  const canCreate = can("registers.financial.create");

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!account) return <div className="p-8 text-destructive">Bank account not found.</div>;

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/finance/bank" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Bank Accounts
        </Link>
      </div>

      <PageHeader
        title={account.account_name}
        description={`${account.bank_name} · ${account.account_no} · ${account.currency}`}
        actions={
          canCreate && account.state === "active" && (
            <Button onClick={() => { setSForm({ statementDate: "", statementBalance: "", notes: "" }); setOpenStatement(true); }}>
              Add Statement
            </Button>
          )
        }
      />

      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div><div className="text-xs text-muted-foreground">Bank</div><div className="font-medium">{account.bank_name}</div></div>
        <div><div className="text-xs text-muted-foreground">Account no.</div><div className="font-mono">{account.account_no}</div></div>
        <div><div className="text-xs text-muted-foreground">Currency</div><div>{account.currency}</div></div>
        <div><div className="text-xs text-muted-foreground">Register balance</div><div className="font-semibold">KES {fmt(account.register_balance)}</div></div>
        {account.owner_unit_name && <div><div className="text-xs text-muted-foreground">Department</div><div>{account.owner_unit_name}</div></div>}
        {account.notes && <div className="col-span-2 sm:col-span-4"><div className="text-xs text-muted-foreground">Notes</div><div>{account.notes}</div></div>}
      </div>

      <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wide">Bank Statements</h2>
      <ResponsiveTable
        rows={account.statements}
        rowKey={(r) => r.id}
        columns={[
          { key: "statement_date", label: "Date", render: (r) => fmtDate(r.statement_date) },
          { key: "statement_balance", label: "Statement balance (KES)", align: "right", render: (r) => fmt(r.statement_balance) },
          { key: "reconciliation_diff", label: "Reconciliation diff (KES)", align: "right", render: (r) => r.reconciliation_diff ? fmt(r.reconciliation_diff) : "—" },
          { key: "notes", label: "Notes", render: (r) => r.notes ?? "—" },
        ]}
        empty="No bank statements uploaded yet."
      />

      <FormDialog open={openStatement} onOpenChange={setOpenStatement} title="Add Bank Statement"
        description="Enter the statement date and closing balance from your bank statement." submitLabel="Save Statement"
        disabled={!sForm.statementDate || sForm.statementBalance === ""}
        onSubmit={async () => {
          try {
            await api.post(`/finance/bank-accounts/${id}/statements`, {
              statementDate: sForm.statementDate,
              statementBalance: Number(sForm.statementBalance),
              notes: sForm.notes || null,
            });
            toast.success("Statement saved.");
            qc.invalidateQueries({ queryKey: ["finance-bank-account", id] });
          } catch (e) { toast.error(errorMessage(e)); throw e; }
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Statement date" htmlFor="bs-date" required>
            <Input id="bs-date" type="date" value={sForm.statementDate} onChange={(e) => setSForm({ ...sForm, statementDate: e.target.value })} />
          </Field>
          <Field label="Closing balance (KES)" htmlFor="bs-balance" required>
            <Input id="bs-balance" type="number" step="0.01" value={sForm.statementBalance} onChange={(e) => setSForm({ ...sForm, statementBalance: e.target.value })} placeholder="0.00" />
          </Field>
        </div>
        <Field label="Notes" htmlFor="bs-notes">
          <Input id="bs-notes" value={sForm.notes} onChange={(e) => setSForm({ ...sForm, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
      <RecordAttachments ownerType="finance.bank_account" ownerId={id} attach={["registers.financial.create"]} hint="Bank statements, reconciliations, account opening letters." className="mt-6 rounded-xl border bg-card p-5" />
    </>
  );
}
