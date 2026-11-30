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
import { SimpleSelect } from "@/components/ui/simple-select";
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
  owner_unit_name?: string;
  warrant_no?: string;
  currency?: string;
}

interface DeptOption { id: string; name: string }

const today = new Date().toISOString().slice(0, 10);

function stateBadge(r: ImprestRow) {
  const isOverdue = r.state === "outstanding" && r.due_by < today;
  const label = isOverdue ? "overdue" : r.state.replace("_", " ");
  const cls = isOverdue
    ? "bg-red-100 text-red-800"
    : {
        outstanding: "bg-blue-100 text-blue-800",
        partial: "bg-amber-100 text-amber-800",
        surrendered: "bg-green-100 text-green-800",
        overdue: "bg-red-100 text-red-800",
        cancelled: "bg-muted text-muted-foreground",
      }[r.state] ?? "bg-muted text-muted-foreground";
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${cls}`}>
      {label}
    </span>
  );
}

function daysOutstanding(r: ImprestRow): string {
  if (["surrendered", "cancelled"].includes(r.state)) return "—";
  const due = new Date(r.due_by).getTime();
  const now = Date.now();
  const diff = Math.floor((now - due) / (1000 * 60 * 60 * 24));
  if (diff < 0) return `${-diff}d left`;
  if (diff === 0) return "Due today";
  return `${diff}d overdue`;
}

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

const CURRENCIES = ["KES", "USD", "EUR", "GBP", "UGX", "TZS"];

export default function ImprestListPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({
    staffId: "", staffName: "", staffNo: "", amount: "", purpose: "",
    issuedOn: "", dueBy: "", ownerUnitId: "", warrantNo: "", currency: "KES", notes: "",
  });

  const q = useQuery<ImprestRow[]>({
    queryKey: ["finance-imprests"],
    queryFn: () => api.get("/finance/imprest"),
    staleTime: 15_000,
  });

  const deptsQ = useQuery<DeptOption[]>({
    queryKey: ["core-depts"],
    queryFn: () => api.get("/core/org?kind=department"),
    staleTime: 60_000,
  });

  const canCreate = can("registers.financial.create");
  const canImport = can("imports.batch.create") && canCreate;
  const canExport = can("reporting.dataset.export");
  const rows = q.data ?? [];
  const depts = deptsQ.data ?? [];
  const formOk = form.staffName.trim().length >= 2 && Number(form.amount) > 0 && form.purpose.trim().length >= 2 && !!form.dueBy;

  return (
    <>
      <PageHeader
        title="Imprest Register"
        description="Track cash advances issued to staff and their surrender status."
        actions={
          <div className="flex flex-wrap gap-2">
            {canExport && (
              <Button variant="outline" size="sm" onClick={() => router.push("/reports/imprests")}>
                <BarChart2 className="size-4" /> Export
              </Button>
            )}
            {canImport && (
              <Button variant="outline" size="sm" onClick={() => router.push("/admin/imports")}>
                <Upload className="size-4" /> Import
              </Button>
            )}
            {canCreate && (
              <Button onClick={() => { setForm({ staffId: "", staffName: "", staffNo: "", amount: "", purpose: "", issuedOn: "", dueBy: "", ownerUnitId: "", warrantNo: "", currency: "KES", notes: "" }); setOpenNew(true); }}>
                <Plus className="size-4" /> New Imprest
              </Button>
            )}
          </div>
        }
      />

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "staff_name", label: "Staff name" },
          { key: "staff_no", label: "Staff no.", render: (r) => r.staff_no ?? "—" },
          { key: "owner_unit_name", label: "Department", render: (r) => r.owner_unit_name ?? "—" },
          { key: "warrant_no", label: "Warrant no.", render: (r) => r.warrant_no ?? "—" },
          { key: "amount", label: "Issued", align: "right", render: (r) => `${r.currency ?? "KES"} ${fmt(r.amount)}` },
          {
            key: "balance",
            label: "Balance",
            align: "right",
            render: (r) => `${r.currency ?? "KES"} ${fmt(Number(r.amount) - Number(r.surrendered_amount) - Number(r.cash_returned))}`,
          },
          { key: "purpose", label: "Purpose" },
          {
            key: "due_by",
            label: "Due by",
            render: (r) => new Date(r.due_by).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }),
          },
          {
            key: "days_outstanding",
            label: "Days outstanding",
            align: "right",
            render: (r) => <span className={r.state === "outstanding" && r.due_by < today ? "text-red-700 font-medium" : ""}>{daysOutstanding(r)}</span>,
          },
          {
            key: "state",
            label: "State",
            render: (r) => stateBadge(r),
          },
        ]}
        onRowClick={(r) => router.push(`/registers/finance/imprest/${r.id}`)}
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
            ownerUnitId: form.ownerUnitId || null,
            warrantNo: form.warrantNo || null,
            currency: form.currency,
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
          <Field label="Department" htmlFor="imp-dept">
            <SimpleSelect
              id="imp-dept"
              value={form.ownerUnitId}
              onChange={(v) => setForm({ ...form, ownerUnitId: v })}
              options={depts.map((d) => ({ value: d.id, label: d.name }))}
              placeholder="Choose department…"
            />
          </Field>
          <Field label="Imprest warrant no." htmlFor="imp-warrant">
            <Input id="imp-warrant" value={form.warrantNo} onChange={(e) => setForm({ ...form, warrantNo: e.target.value })} placeholder="e.g. IW/2026/001" />
          </Field>
          <Field label="Amount" htmlFor="imp-amount" required>
            <Input id="imp-amount" type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="e.g. 50000.00" />
          </Field>
          <Field label="Currency" htmlFor="imp-currency">
            <SimpleSelect
              id="imp-currency"
              value={form.currency}
              onChange={(v) => setForm({ ...form, currency: v })}
              options={CURRENCIES.map((c) => ({ value: c, label: c }))}
            />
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
