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
import { expand } from "@/lib/abbreviations";
import { formatDate, todayEat } from "@/lib/format";
import { useAuth } from "@/components/providers/providers";

export default function RevaluationsPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({ docType: "RVL", assetId: "", valuationDate: todayEat(), valuerName: "", valuationBasis: "", notes: "", newValue: "" });

  const q = useQuery({
    queryKey: ["revaluations"],
    queryFn: () => api.get<any[]>("/valuation/revaluations"),
    staleTime: 30_000,
  });

  const formOk = form.assetId && form.valuationDate && form.newValue;

  return (
    <>
      <PageHeader
        title="Revaluations & impairments"
        description={`${expand("RVL")} and ${expand("IMP")} documents prepared by the Valuer.`}
        actions={can("valuation.revaluation.create") && (
          <Button onClick={() => setOpenNew(true)}><Plus className="size-4" /> New</Button>
        )}
      />

      <ResponsiveTable
        rows={q.data ?? []}
        rowKey={(r: any) => r.id}
        columns={[
          { key: "doc_no", label: "Doc no.", render: (r: any) => r.doc_no ?? "DRAFT" },
          { key: "doc_type", label: "Type", render: (r: any) => <StatusBadge status={r.doc_type} /> },
          { key: "asset_id", label: "Asset", render: (r: any) => r.asset_id ? <span className="font-mono text-xs">{r.asset_id}</span> : "—" },
          { key: "class_code", label: "Class", render: (r: any) => r.class_code ?? "—" },
          { key: "valuation_date", label: "Valuation date", render: (r: any) => formatDate(r.valuation_date) },
          { key: "valuer_name", label: "Valuer", render: (r: any) => r.valuer_name ?? "—" },
          { key: "state", label: "State", render: (r: any) => <StatusBadge status={r.state} /> },
        ]}
        empty="No revaluations. Create a revaluation or impairment document from this page."
      />

      <FormDialog open={openNew} onOpenChange={setOpenNew} title="New revaluation / impairment"
        description="Creates a document for one asset. For bulk revaluations, use the import wizard."
        submitLabel="Save draft" disabled={!formOk}
        onSubmit={async () => {
          await api.post("/valuation/revaluations", {
            docType: form.docType, assetId: form.assetId,
            valuationDate: form.valuationDate, valuerName: form.valuerName || null,
            valuationBasis: form.valuationBasis || null, notes: form.notes || null,
            lines: [{ assetId: form.assetId, newValue: form.newValue }],
          });
          toast.success("Draft saved");
          qc.invalidateQueries({ queryKey: ["revaluations"] });
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type" htmlFor="rv-type" required>
            <SimpleSelect id="rv-type" value={form.docType} onChange={(v) => setForm({ ...form, docType: v })}
              options={[{ value: "RVL", label: "Revaluation (RVL)" }, { value: "IMP", label: "Impairment (IMP)" }]} />
          </Field>
          <Field label="Asset ID" htmlFor="rv-asset" required hint="UUID from the asset register">
            <Input id="rv-asset" value={form.assetId} onChange={(e) => setForm({ ...form, assetId: e.target.value })} placeholder="Paste asset UUID" />
          </Field>
          <Field label="New value (KES)" htmlFor="rv-val" required>
            <Input id="rv-val" type="number" min="0" step="0.01" value={form.newValue} onChange={(e) => setForm({ ...form, newValue: e.target.value })} />
          </Field>
          <Field label="Valuation date" htmlFor="rv-date" required>
            <Input id="rv-date" type="date" value={form.valuationDate} onChange={(e) => setForm({ ...form, valuationDate: e.target.value })} />
          </Field>
          <Field label="Valuer name" htmlFor="rv-valuer">
            <Input id="rv-valuer" value={form.valuerName} onChange={(e) => setForm({ ...form, valuerName: e.target.value })} />
          </Field>
          <Field label="Valuation basis" htmlFor="rv-basis" hint="e.g. Market value, Depreciated replacement cost">
            <Input id="rv-basis" value={form.valuationBasis} onChange={(e) => setForm({ ...form, valuationBasis: e.target.value })} />
          </Field>
        </div>
        <Field label="Notes" htmlFor="rv-notes">
          <Input id="rv-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
      </FormDialog>
    </>
  );
}
