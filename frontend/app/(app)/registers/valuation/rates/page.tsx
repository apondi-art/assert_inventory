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
import { SimpleSelect } from "@/components/ui/simple-select";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { api } from "@/lib/api";
import { formatDate, todayEat } from "@/lib/format";
import { useAuth } from "@/components/providers/providers";
import { DEPRECIABLE_CLASS_OPTIONS, ASSET_CLASS_LABEL } from "@/lib/asset-classes";
const METHODS = [
  { value: "straight_line", label: "Straight line" },
  { value: "reducing_balance", label: "Reducing balance" },
  { value: "units_of_production", label: "Units of production" },
  { value: "depletion", label: "Depletion" },
  { value: "none", label: "None (non-depreciable)" },
];

export default function DepRatesPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({ classCode: "", method: "straight_line", annualRatePct: "", usefulLifeYears: "", residualPct: "0", effectiveFrom: todayEat(), notes: "" });

  const q = useQuery({
    queryKey: ["dep-rates"],
    queryFn: () => api.get<any[]>("/valuation/rates"),
    staleTime: 60_000,
  });

  const formOk = form.classCode && form.method && form.effectiveFrom;

  return (
    <>
      <PageHeader
        title="Depreciation rates"
        description="The Valuer proposes rates; the Head of AMU approves them."
        actions={can("valuation.rate.create") && (
          <Button onClick={() => setOpenNew(true)}><Plus className="size-4" /> Propose rate</Button>
        )}
      />

      <ResponsiveTable
        rows={q.data ?? []}
        rowKey={(r: any) => r.id}
        columns={[
          { key: "class_code", label: "Class", render: (r: any) => ASSET_CLASS_LABEL[r.class_code] ?? r.class_code },
          { key: "method", label: "Method", render: (r: any) => r.method.replace(/_/g, " ") },
          { key: "annual_rate_pct", label: "Annual rate %", align: "right", render: (r: any) => r.annual_rate_pct ? `${r.annual_rate_pct}%` : "—" },
          { key: "useful_life_years", label: "Useful life (years)", align: "right", render: (r: any) => r.useful_life_years ?? "—" },
          { key: "residual_pct", label: "Residual %", align: "right", render: (r: any) => `${r.residual_pct}%` },
          { key: "effective_from", label: "Effective from", render: (r: any) => formatDate(r.effective_from) },
          { key: "effective_to", label: "Effective to", render: (r: any) => r.effective_to ?? "Current" },
          { key: "state", label: "State", render: (r: any) => <StatusBadge status={r.state} /> },
        ]}
        empty="No rates. The Valuer must propose depreciation rates before the first depreciation run."
      />

      <FormDialog open={openNew} onOpenChange={setOpenNew} title="Propose a depreciation rate"
        description="This creates an RTE document that goes to the Head of AMU for approval."
        submitLabel="Save draft" disabled={!formOk}
        onSubmit={async () => {
          await api.post("/valuation/rates", {
            classCode: form.classCode, method: form.method,
            annualRatePct: form.annualRatePct || null, usefulLifeYears: form.usefulLifeYears || null,
            residualPct: form.residualPct || "0", effectiveFrom: form.effectiveFrom, notes: form.notes || null,
          });
          toast.success("Rate draft saved");
          qc.invalidateQueries({ queryKey: ["dep-rates"] });
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Asset class" htmlFor="r-class" required>
            <SimpleSelect id="r-class" value={form.classCode} onChange={(v) => setForm({ ...form, classCode: v })}
              options={DEPRECIABLE_CLASS_OPTIONS} placeholder="Choose…" />
          </Field>
          <Field label="Method" htmlFor="r-method" required>
            <SimpleSelect id="r-method" value={form.method} onChange={(v) => setForm({ ...form, method: v })} options={METHODS} />
          </Field>
          <Field label="Annual rate (%)" htmlFor="r-rate" hint="e.g. 20 for 20% p.a.">
            <Input id="r-rate" type="number" min="0" max="100" step="0.01" value={form.annualRatePct} onChange={(e) => setForm({ ...form, annualRatePct: e.target.value })} />
          </Field>
          <Field label="Useful life (years)" htmlFor="r-life">
            <Input id="r-life" type="number" min="1" step="0.5" value={form.usefulLifeYears} onChange={(e) => setForm({ ...form, usefulLifeYears: e.target.value })} />
          </Field>
          <Field label="Residual (%)" htmlFor="r-resid" hint="% of original cost to keep as residual value">
            <Input id="r-resid" type="number" min="0" max="100" step="0.01" value={form.residualPct} onChange={(e) => setForm({ ...form, residualPct: e.target.value })} />
          </Field>
          <Field label="Effective from" htmlFor="r-eff" required>
            <Input id="r-eff" type="date" value={form.effectiveFrom} onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })} />
          </Field>
        </div>
        <Field label="Notes" htmlFor="r-notes">
          <Input id="r-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
      </FormDialog>
    </>
  );
}
