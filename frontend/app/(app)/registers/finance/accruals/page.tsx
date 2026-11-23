"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/patterns/page-header";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";

interface AccrualRow {
  id: string;
  description: string;
  amount: string;
  due_date?: string;
  utilised_amount: string;
  state: string;
}

const STATE_BADGE: Record<string, string> = {
  open: "bg-blue-100 text-blue-800",
  partial: "bg-amber-100 text-amber-800",
  utilised: "bg-green-100 text-green-800",
  overdue: "bg-red-100 text-red-800",
  reversed: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

export default function AccrualsListPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);
  const [openUtilise, setOpenUtilise] = useState<string | null>(null);
  const [reversingId, setReversingId] = useState<string | null>(null);
  const [form, setForm] = useState({ description: "", amount: "", dueDate: "", notes: "" });
  const [uForm, setUForm] = useState({ amount: "", notes: "" });

  const q = useQuery<AccrualRow[]>({
    queryKey: ["finance-accruals"],
    queryFn: () => api.get("/finance/accruals"),
    staleTime: 15_000,
  });

  const canCreate = can("registers.financial.create");
  const rows = q.data ?? [];
  const formOk = form.description.trim().length >= 2 && Number(form.amount) > 0;

  return (
    <>
      <PageHeader
        title="Accruals and Provisions"
        description="Accrued expenses and provisions for future obligations."
        actions={
          canCreate && (
            <Button onClick={() => { setForm({ description: "", amount: "", dueDate: "", notes: "" }); setOpenNew(true); }}>
              <Plus className="size-4" /> New Accrual
            </Button>
          )
        }
      />

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "description", label: "Description" },
          { key: "amount", label: "Amount (KES)", align: "right", render: (r) => fmt(r.amount) },
          { key: "utilised_amount", label: "Utilised (KES)", align: "right", render: (r) => fmt(r.utilised_amount) },
          { key: "balance", label: "Balance (KES)", align: "right", render: (r) => fmt(Number(r.amount) - Number(r.utilised_amount)) },
          {
            key: "due_date", label: "Due date",
            render: (r) => r.due_date ? new Date(r.due_date).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—",
          },
          {
            key: "state", label: "State",
            render: (r) => (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[r.state] ?? "bg-muted text-muted-foreground"}`}>
                {r.state}
              </span>
            ),
          },
        ]}
        actions={canCreate ? (r) => !["utilised", "reversed", "cancelled"].includes(r.state) ? (
          <div className="flex gap-1">
            <Button size="sm" variant="ghost"
              onClick={() => { setUForm({ amount: "", notes: "" }); setOpenUtilise(r.id); }}>
              Utilise
            </Button>
            <Button size="sm" variant="ghost"
              disabled={reversingId === r.id}
              onClick={async () => {
                setReversingId(r.id);
                try {
                  await api.post(`/finance/accruals/${r.id}/reverse`, {});
                  toast.success("Accrual reversed.");
                  qc.invalidateQueries({ queryKey: ["finance-accruals"] });
                } catch (e) { toast.error(errorMessage(e)); }
                finally { setReversingId(null); }
              }}>
              Reverse
            </Button>
          </div>
        ) : null : undefined}
        empty="No accruals recorded yet."
      />

      <FormDialog open={openNew} onOpenChange={setOpenNew} title="New Accrual"
        description="Record an accrued expense or provision." submitLabel="Create Accrual" disabled={!formOk}
        onSubmit={async () => {
          await api.post("/finance/accruals", {
            description: form.description, amount: Number(form.amount),
            dueDate: form.dueDate || null, notes: form.notes || null,
          });
          toast.success("Accrual created.");
          qc.invalidateQueries({ queryKey: ["finance-accruals"] });
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (KES)" htmlFor="ac-amount" required>
            <Input id="ac-amount" type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Due date" htmlFor="ac-due">
            <Input id="ac-due" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          </Field>
        </div>
        <Field label="Description" htmlFor="ac-desc" required>
          <Input id="ac-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="e.g. Accrued audit fees" />
        </Field>
        <Field label="Notes" htmlFor="ac-notes">
          <Input id="ac-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>

      {openUtilise && (
        <FormDialog open={!!openUtilise} onOpenChange={(o) => !o && setOpenUtilise(null)} title="Record Utilisation"
          description="Enter the amount being utilised from this accrual." submitLabel="Save"
          disabled={!(Number(uForm.amount) > 0)}
          onSubmit={async () => {
            try {
              await api.post(`/finance/accruals/${openUtilise}/utilise`, {
                amount: Number(uForm.amount), notes: uForm.notes || null,
              });
              toast.success("Utilisation recorded.");
              qc.invalidateQueries({ queryKey: ["finance-accruals"] });
              setOpenUtilise(null);
            } catch (e) { toast.error(errorMessage(e)); throw e; }
          }}>
          <Field label="Amount (KES)" htmlFor="ut-amount" required>
            <Input id="ut-amount" type="number" min="0.01" step="0.01" value={uForm.amount} onChange={(e) => setUForm({ ...uForm, amount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Notes" htmlFor="ut-notes">
            <Input id="ut-notes" value={uForm.notes} onChange={(e) => setUForm({ ...uForm, notes: e.target.value })} placeholder="Optional" />
          </Field>
        </FormDialog>
      )}
    </>
  );
}
