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

interface DeptOption { id: string; name: string }

interface GuaranteeRow {
  id: string;
  description: string;
  beneficiary_name: string;
  guarantee_ref?: string;
  amount: string;
  current_amount: string;
  expiry_date: string;
  state: string;
}

const STATE_BADGE: Record<string, string> = {
  active: "bg-green-100 text-green-800",
  expired: "bg-muted text-muted-foreground",
  called: "bg-red-100 text-red-800",
  cancelled: "bg-muted text-muted-foreground",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function GuaranteesListPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({
    description: "", beneficiaryName: "", guaranteeRef: "", amount: "", ratePct: "",
    startDate: "", expiryDate: "", ownerUnitId: "", notes: "",
  });

  const q = useQuery<GuaranteeRow[]>({
    queryKey: ["legal-guarantees"],
    queryFn: () => api.get("/legal/guarantees"),
    staleTime: 15_000,
  });

  const deptsQ = useQuery<DeptOption[]>({
    queryKey: ["core-depts"],
    queryFn: () => api.get("/core/org?kind=department"),
    staleTime: 60_000,
  });
  const depts = deptsQ.data ?? [];

  const canCreate = can("registers.legal.create");
  const canImport = can("imports.batch.create") && canCreate;
  const canExport = can("reporting.dataset.export");
  const rows = q.data ?? [];
  const formOk = form.description.trim().length >= 2 && form.beneficiaryName.trim().length >= 2 &&
    Number(form.amount) > 0 && form.startDate && form.expiryDate;

  return (
    <>
      <PageHeader
        title="Guarantees & Indemnities"
        description="Financial guarantees given by the county on behalf of others."
        actions={
          <div className="flex flex-wrap gap-2">
            {canExport && (
              <Button variant="outline" size="sm" onClick={() => router.push("/reports/guarantees")}>
                <BarChart2 className="size-4" /> Export
              </Button>
            )}
            {canImport && (
              <Button variant="outline" size="sm" onClick={() => router.push("/admin/imports")}>
                <Upload className="size-4" /> Import
              </Button>
            )}
            {canCreate && (
              <Button onClick={() => { setForm({ description: "", beneficiaryName: "", guaranteeRef: "", amount: "", ratePct: "", startDate: "", expiryDate: "", ownerUnitId: "", notes: "" }); setOpenNew(true); }}>
                <Plus className="size-4" /> New Guarantee
              </Button>
            )}
          </div>
        }
      />

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "description", label: "Description" },
          { key: "beneficiary_name", label: "Beneficiary" },
          { key: "amount", label: "Original (KES)", align: "right", render: (r) => fmt(r.amount) },
          { key: "current_amount", label: "Current (KES)", align: "right", render: (r) => fmt(r.current_amount) },
          { key: "expiry_date", label: "Expiry date", render: (r) => fmtDate(r.expiry_date) },
          {
            key: "state",
            label: "State",
            render: (r) => (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[r.state] ?? "bg-muted text-muted-foreground"}`}>
                {r.state}
              </span>
            ),
          },
        ]}
        onRowClick={(r) => router.push(`/registers/legal/guarantees/${r.id}`)}
        empty="No guarantees recorded yet."
      />

      <FormDialog
        open={openNew}
        onOpenChange={setOpenNew}
        title="New Guarantee"
        description="Record a financial guarantee given by the county."
        submitLabel="Create Guarantee"
        disabled={!formOk}
        onSubmit={async () => {
          const created = await api.post<{ id: string }>("/legal/guarantees", {
            description: form.description,
            beneficiaryName: form.beneficiaryName,
            guaranteeRef: form.guaranteeRef || null,
            amount: Number(form.amount),
            ratePct: form.ratePct ? Number(form.ratePct) : undefined,
            startDate: form.startDate,
            expiryDate: form.expiryDate,
            ownerUnitId: form.ownerUnitId || null,
            notes: form.notes || null,
          });
          toast.success("Guarantee created.");
          qc.invalidateQueries({ queryKey: ["legal-guarantees"] });
          router.push(`/registers/legal/guarantees/${created.id}`);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Description" htmlFor="g-desc" required>
            <Input id="g-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="e.g. Performance bond for XYZ Project" />
          </Field>
          <Field label="Beneficiary name" htmlFor="g-ben" required>
            <Input id="g-ben" value={form.beneficiaryName} onChange={(e) => setForm({ ...form, beneficiaryName: e.target.value })} placeholder="e.g. National Treasury" />
          </Field>
          <Field label="Guarantee ref" htmlFor="g-ref">
            <Input id="g-ref" value={form.guaranteeRef} onChange={(e) => setForm({ ...form, guaranteeRef: e.target.value })} placeholder="e.g. GUAR-2026-001" />
          </Field>
          <Field label="Original amount (KES)" htmlFor="g-amount" required>
            <Input id="g-amount" type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Interest rate (%)" htmlFor="g-rate">
            <Input id="g-rate" type="number" min="0" step="0.0001" value={form.ratePct} onChange={(e) => setForm({ ...form, ratePct: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Start date" htmlFor="g-start" required>
            <Input id="g-start" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          </Field>
          <Field label="Expiry date" htmlFor="g-expiry" required>
            <Input id="g-expiry" type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} />
          </Field>
          <Field label="Department" htmlFor="g-unit">
            <SimpleSelect
              id="g-unit"
              value={form.ownerUnitId}
              onChange={(v) => setForm({ ...form, ownerUnitId: v })}
              options={depts.map((d) => ({ value: d.id, label: d.name }))}
              placeholder="Choose department…"
            />
          </Field>
        </div>
        <Field label="Notes" htmlFor="g-notes">
          <Input id="g-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
    </>
  );
}
