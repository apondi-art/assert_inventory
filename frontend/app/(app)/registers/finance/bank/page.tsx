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

interface BankAccountRow {
  id: string;
  account_name: string;
  bank_name: string;
  account_no: string;
  currency: string;
  register_balance: string;
  state: string;
}

const STATE_BADGE: Record<string, string> = {
  active: "bg-green-100 text-green-800",
  closed: "bg-muted text-muted-foreground",
  dormant: "bg-amber-100 text-amber-800",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

export default function BankListPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({ accountName: "", bankName: "", accountNo: "", currency: "KES", notes: "" });

  const q = useQuery<BankAccountRow[]>({
    queryKey: ["finance-bank-accounts"],
    queryFn: () => api.get("/finance/bank-accounts"),
    staleTime: 15_000,
  });

  const canCreate = can("registers.financial.create");
  const rows = q.data ?? [];
  const formOk = form.accountName.trim().length >= 2 && form.bankName.trim().length >= 2 && form.accountNo.trim().length >= 2;

  return (
    <>
      <PageHeader
        title="Bank Accounts"
        description="County bank accounts and reconciliation statements."
        actions={
          canCreate && (
            <Button onClick={() => { setForm({ accountName: "", bankName: "", accountNo: "", currency: "KES", notes: "" }); setOpenNew(true); }}>
              <Plus className="size-4" /> New Account
            </Button>
          )
        }
      />

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "account_name", label: "Account name" },
          { key: "bank_name", label: "Bank" },
          { key: "account_no", label: "Account no." },
          { key: "currency", label: "Currency" },
          { key: "register_balance", label: "Register balance", align: "right", render: (r) => fmt(r.register_balance) },
          {
            key: "state", label: "State",
            render: (r) => (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[r.state] ?? "bg-muted text-muted-foreground"}`}>
                {r.state}
              </span>
            ),
          },
        ]}
        actions={(r) => (
          <Button size="sm" variant="ghost" onClick={() => router.push(`/registers/finance/bank/${r.id}`)}>
            Open <ChevronRight className="size-3" />
          </Button>
        )}
        empty="No bank accounts recorded yet."
      />

      <FormDialog open={openNew} onOpenChange={setOpenNew} title="New Bank Account"
        description="Register a county bank account." submitLabel="Create Account" disabled={!formOk}
        onSubmit={async () => {
          const created = await api.post<{ id: string }>("/finance/bank-accounts", {
            accountName: form.accountName, bankName: form.bankName, accountNo: form.accountNo,
            currency: form.currency || "KES", notes: form.notes || null,
          });
          toast.success("Bank account created.");
          qc.invalidateQueries({ queryKey: ["finance-bank-accounts"] });
          router.push(`/registers/finance/bank/${created.id}`);
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Account name" htmlFor="ba-name" required>
            <Input id="ba-name" value={form.accountName} onChange={(e) => setForm({ ...form, accountName: e.target.value })} placeholder="e.g. County Revenue Account" />
          </Field>
          <Field label="Bank name" htmlFor="ba-bank" required>
            <Input id="ba-bank" value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} placeholder="e.g. KCB Bank Kenya" />
          </Field>
          <Field label="Account number" htmlFor="ba-no" required>
            <Input id="ba-no" value={form.accountNo} onChange={(e) => setForm({ ...form, accountNo: e.target.value })} placeholder="e.g. 1234567890" />
          </Field>
          <Field label="Currency" htmlFor="ba-currency">
            <Input id="ba-currency" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} placeholder="KES" />
          </Field>
        </div>
        <Field label="Notes" htmlFor="ba-notes">
          <Input id="ba-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
    </>
  );
}
