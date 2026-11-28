"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { AssetPicker } from "@/components/patterns/pickers";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { api } from "@/lib/api";
import { AttachmentPicker, attachAfterCreate } from "@/components/patterns/attachments";
import { todayEat } from "@/lib/format";

const kes = (v: number) => v.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * New revaluation or impairment. Opened from the asset (asset fixed) or from the Revaluations page (asset picked).
 * Shows the value now and the surplus or deficit the new value would post.
 */
export function RevaluationDialog({ open, onOpenChange, assetId, onCreated }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Set when the dialog is opened from an asset. */
  assetId?: string;
  onCreated?: () => void;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ docType: "RVL", assetId: "", newValue: "", valuationDate: todayEat(), valuerName: "", valuationBasis: "", notes: "" });
  const [files, setFiles] = useState<File[]>([]);
  const chosen = assetId ?? form.assetId;
  const asset = useQuery({ queryKey: ["asset", chosen], queryFn: () => api.get<any>(`/assets/assets/${chosen}`), enabled: open && !!chosen });
  const current = asset.data ? Number(asset.data.nbv) : null;
  const diff = current != null && form.newValue !== "" ? Number(form.newValue) - current : null;
  // An impairment must lower the value; the backend rejects anything else.
  const impInvalid = form.docType === "IMP" && diff != null && diff >= 0;
  const diffLabel = form.docType === "IMP" ? "impairment loss" : diff != null && diff >= 0 ? "surplus" : "deficit";

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title="Revalue or impair an asset"
      description="Record a new value from a valuation report. It goes to the AMU for review, then to the Head of AMU to post."
      submitLabel="Save draft" disabled={!chosen || form.newValue === "" || Number(form.newValue) < 0 || impInvalid || !form.valuationDate}
      onSubmit={async () => {
        const rev = await api.post<{ id: string }>("/valuation/revaluations", {
          docType: form.docType, assetId: chosen, valuationDate: form.valuationDate, valuerName: form.valuerName || null,
          valuationBasis: form.valuationBasis || null, notes: form.notes || null,
          lines: [{ assetId: chosen, newValue: Number(form.newValue).toFixed(2) }],
        });
        await attachAfterCreate("valuation.revaluation", rev.id, files, "Draft saved. Submit it for approval from the list.");
        qc.invalidateQueries({ queryKey: ["revaluations"] });
        setForm({ docType: "RVL", assetId: "", newValue: "", valuationDate: todayEat(), valuerName: "", valuationBasis: "", notes: "" });
        setFiles([]);
        onCreated?.();
      }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type" htmlFor="rv-type" required>
          <SimpleSelect id="rv-type" value={form.docType} onChange={(v) => setForm({ ...form, docType: v })}
            options={[{ value: "RVL", label: "Revaluation (new market value)" }, { value: "IMP", label: "Impairment (value has fallen)" }]} />
        </Field>
        <Field label="Valuation date" htmlFor="rv-date" required>
          <Input id="rv-date" type="date" value={form.valuationDate} onChange={(e) => setForm({ ...form, valuationDate: e.target.value })} />
        </Field>
        {!assetId && (
          <Field label="Asset" htmlFor="rv-asset" required className="sm:col-span-2">
            <AssetPicker id="rv-asset" value={form.assetId} onChange={(v) => setForm({ ...form, assetId: v })} />
          </Field>
        )}
        <Field label="New value (KES)" htmlFor="rv-val" required
          hint={current != null ? `Value now: KES ${kes(current)}${diff != null ? ` · ${impInvalid ? "must be below the value now" : `${diffLabel} of KES ${kes(Math.abs(diff))}`}` : ""}` : undefined}>
          <Input id="rv-val" type="number" inputMode="decimal" min="0" step="0.01" value={form.newValue} onChange={(e) => setForm({ ...form, newValue: e.target.value })} />
        </Field>
        <Field label="Valuer" htmlFor="rv-valuer">
          <Input id="rv-valuer" value={form.valuerName} onChange={(e) => setForm({ ...form, valuerName: e.target.value })} />
        </Field>
        <Field label="Valuation basis" htmlFor="rv-basis" hint="e.g. Market value, Ministry of Lands zonal map" className="sm:col-span-2">
          <Input id="rv-basis" value={form.valuationBasis} onChange={(e) => setForm({ ...form, valuationBasis: e.target.value })} />
        </Field>
      </div>
      <Field label="Notes" htmlFor="rv-notes">
        <Input id="rv-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </Field>
      <AttachmentPicker files={files} onChange={setFiles} hint="Optional. The valuation report, photos." />
    </FormDialog>
  );
}
