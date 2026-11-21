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

interface ImprestRow {
  id: string;
  staff_name: string;
  staff_no?: string;
  amount: string;
  purpose: string;
  issued_on: string;
  due_by: string;
  surrendered_amount: string;
  cash_returned: string;
  state: string;
}

const STATE_BADGE: Record<string, string> = {
  outstanding: "bg-blue-100 text-blue-800",
  partial: "bg-amber-100 text-amber-800",
  surrendered: "bg-green-100 text-green-800",
  overdue: "bg-red-100 text-red-800",
  cancelled: "bg-muted text-muted-foreground",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

export default function ImprestListPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({
    staffId: "", staffName: "", staffNo: "", amount: "", purpose: "", issuedOn: "", dueBy: "", notes: "",
  });

  const q = useQuery<ImprestRow[]>({
    queryKey: ["finance-imprests"],
    queryFn: () => api.get("/finance/imprest"),
    staleTime: 15_000,
  });

  const canCreate = can("registers.financial.create");
  const rows = q.data ?? [];
  const formOk = form.staffName.trim().length >= 2 && Number(form.amount) > 0 && form.purpose.trim().length >= 2 && !!form.dueBy;

  return (
    <>
      <PageHeader
        title="Imprest Register"
        description="Track cash advances issued to staff and their surrender status."
        actions={
          canCreate && (
            <Button onClick={() => { setForm({ staffId: "", staffName: "", staffNo: "", amount: "", purpose: "", issuedOn: "", dueBy: "", notes: "" }); setOpenNew(true); }}>
              <Plus className="size-4" /> New Imprest
            </Button>
          )
        }
      />

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "staff_name", label: "Staff name" },
          { key: "staff_no", label: "Staff no.", render: (r) => r.staff_no ?? "—" },
          { key: "amount", label: "Issued (KES)", align: "right", render: (r) => fmt(r.amount) },
          {
            key: "balance",
            label: "Balance (KES)",
            align: "right",
            render: (r) => fmt(Number(r.amount) - Number(r.surrendered_amount) - Number(r.cash_returned)),
          },
          { key: "purpose", label: "Purpose" },
          {
            key: "due_by",
            label: "Due by",
            render: (r) => new Date(r.due_by).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }),
          },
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
        actions={(r) => (
          <Button size="sm" variant="ghost" onClick={() => router.push(`/registers/finance/imprest/${r.id}`)}>
            Open <ChevronRight className="size-3" />
          </Button>
        )}
        empty="No imprests recorded yet."
      />

      <FormDialog
        open={openNew}
        onOpenChange={setOpenNew}
        title="New Imprest"
        description="Record a cash advance issued to a staff member."
        submitLabel="Create Imprest"
        disabled={!formOk}
        onSubmit={async () => {
          const created = await api.post<{ id: string }>("/finance/imprest", {
            staffId: form.staffId || "00000000-0000-0000-0000-000000000000",
            staffName: form.staffName,
            staffNo: form.staffNo || null,
            amount: Number(form.amount),
            purpose: form.purpose,
            issuedOn: form.issuedOn || undefined,
            dueBy: form.dueBy,
            notes: form.notes || null,
          });
          toast.success("Imprest created.");
          qc.invalidateQueries({ queryKey: ["finance-imprests"] });
          router.push(`/registers/finance/imprest/${created.id}`);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Staff name" htmlFor="imp-staff-name" required>
            <Input id="imp-staff-name" value={form.staffName} onChange={(e) => setForm({ ...form, staffName: e.target.value })} placeholder="Full name" />
          </Field>
          <Field label="Staff no." htmlFor="imp-staff-no">
            <Input id="imp-staff-no" value={form.staffNo} onChange={(e) => setForm({ ...form, staffNo: e.target.value })} placeholder="e.g. 10045" />
          </Field>
          <Field label="Amount (KES)" htmlFor="imp-amount" required>
            <Input id="imp-amount" type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="e.g. 50000.00" />
          </Field>
          <Field label="Due by" htmlFor="imp-due" required>
            <Input id="imp-due" type="date" value={form.dueBy} onChange={(e) => setForm({ ...form, dueBy: e.target.value })} />
          </Field>
          <Field label="Date issued" htmlFor="imp-issued">
            <Input id="imp-issued" type="date" value={form.issuedOn} onChange={(e) => setForm({ ...form, issuedOn: e.target.value })} />
          </Field>
        </div>
        <Field label="Purpose" htmlFor="imp-purpose" required>
          <Input id="imp-purpose" value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} placeholder="e.g. Field supervision trip to Homa Bay" />
        </Field>
        <Field label="Notes" htmlFor="imp-notes">
          <Input id="imp-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
    </>
  );
}
