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

interface PensionRow {
  id: string;
  staff_name: string;
  staff_no?: string;
  id_no?: string;
  monthly_pension: string;
  total_paid: string;
  state: string;
}

const STATE_BADGE: Record<string, string> = {
  active: "bg-green-100 text-green-800",
  suspended: "bg-amber-100 text-amber-800",
  deceased: "bg-muted text-muted-foreground",
  closed: "bg-muted text-muted-foreground",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

export default function PensionsListPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({ staffName: "", staffNo: "", idNo: "", monthlyPension: "", notes: "" });

  const q = useQuery<PensionRow[]>({
    queryKey: ["finance-pensions"],
    queryFn: () => api.get("/finance/pensions"),
    staleTime: 15_000,
  });

  const canCreate = can("registers.financial.create");
  const rows = q.data ?? [];
  const formOk = form.staffName.trim().length >= 2 && Number(form.monthlyPension) > 0;

  return (
    <>
      <PageHeader
        title="Pensions Payable"
        description="Monthly pension payments to retired county staff."
        actions={
          canCreate && (
            <Button onClick={() => { setForm({ staffName: "", staffNo: "", idNo: "", monthlyPension: "", notes: "" }); setOpenNew(true); }}>
              <Plus className="size-4" /> New Pension
            </Button>
          )
        }
      />

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "staff_name", label: "Pensioner" },
          { key: "staff_no", label: "Staff no.", render: (r) => r.staff_no ?? "—" },
          { key: "id_no", label: "ID no.", render: (r) => r.id_no ?? "—" },
          { key: "monthly_pension", label: "Monthly (KES)", align: "right", render: (r) => fmt(r.monthly_pension) },
          { key: "total_paid", label: "Total paid (KES)", align: "right", render: (r) => fmt(r.total_paid) },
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
          <Button size="sm" variant="ghost" onClick={() => router.push(`/registers/finance/pensions/${r.id}`)}>
            Open <ChevronRight className="size-3" />
          </Button>
        )}
        empty="No pension records yet."
      />

      <FormDialog open={openNew} onOpenChange={setOpenNew} title="New Pension Record"
        description="Register a pensioner for monthly payments." submitLabel="Create Pension" disabled={!formOk}
        onSubmit={async () => {
          const created = await api.post<{ id: string }>("/finance/pensions", {
            staffName: form.staffName, staffNo: form.staffNo || null, idNo: form.idNo || null,
            monthlyPension: Number(form.monthlyPension), notes: form.notes || null,
          });
          toast.success("Pension record created.");
          qc.invalidateQueries({ queryKey: ["finance-pensions"] });
          router.push(`/registers/finance/pensions/${created.id}`);
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pensioner name" htmlFor="pen-name" required>
            <Input id="pen-name" value={form.staffName} onChange={(e) => setForm({ ...form, staffName: e.target.value })} placeholder="Full name" />
          </Field>
          <Field label="Staff no." htmlFor="pen-staff-no">
            <Input id="pen-staff-no" value={form.staffNo} onChange={(e) => setForm({ ...form, staffNo: e.target.value })} placeholder="e.g. 10045" />
          </Field>
          <Field label="ID number" htmlFor="pen-id-no">
            <Input id="pen-id-no" value={form.idNo} onChange={(e) => setForm({ ...form, idNo: e.target.value })} placeholder="National ID no." />
          </Field>
          <Field label="Monthly pension (KES)" htmlFor="pen-amount" required>
            <Input id="pen-amount" type="number" min="0.01" step="0.01" value={form.monthlyPension} onChange={(e) => setForm({ ...form, monthlyPension: e.target.value })} placeholder="0.00" />
          </Field>
        </div>
        <Field label="Notes" htmlFor="pen-notes">
          <Input id="pen-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
    </>
  );
}
