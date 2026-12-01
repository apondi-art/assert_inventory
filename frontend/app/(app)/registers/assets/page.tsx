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
import { StatusBadge } from "@/components/patterns/status-badge";
import { api } from "@/lib/api";
import { useCodes, useOwners } from "@/lib/hooks";
import { useAuth } from "@/components/providers/providers";
import { ASSET_CLASS_OPTIONS, ASSET_CLASS_LABEL } from "@/lib/asset-classes";
import { plainName } from "@/lib/abbreviations";
import { attachFiles, DocumentSlotsInput, type PendingFiles } from "@/components/assets/documents";
import { applyClassFieldChange, ClassFieldInputs, classFieldsComplete, classFieldsValid, useClassFields, type ClassValues, type StandardFieldUse } from "@/components/assets/class-fields";

const ASSET_CLASSES = [...ASSET_CLASS_OPTIONS];

export default function AssetRegisterPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const owners = useOwners();
  const sources = useCodes("source_of_funds");
  const modes = useCodes("acquisition_mode");
  const conditions = useCodes("condition");

  const classFields = useClassFields();
  const [attrs, setAttrs] = useState<ClassValues>({});
  // Class fields the person has set themselves; a pre-fill never overwrites them.
  const [touchedAttrs, setTouchedAttrs] = useState<ReadonlySet<string>>(new Set());
  const [files, setFiles] = useState<PendingFiles>({});
  const [filter, setFilter] = useState({ classCode: "", ownerId: "", lifecycleStatus: "", q: "" });
  const [page, setPage] = useState(1);
  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({
    docType: "REG", ownerUnitId: "", classCode: "", description: "",
    acquisitionCost: "", acquisitionDate: "", commissionedDate: "", yearOfPurchase: "", serialNo: "", make: "", model: "",
    sourceOfFundsId: "", modeOfAcquisitionId: "", conditionId: "", notes: "",
  });

  const q = useQuery({
    queryKey: ["assets", filter, page],
    queryFn: () => api.get<any>("/assets/assets", { ...filter, page, pageSize: 50 }),
    staleTime: 30_000,
  });

  const canCreate = can("assets.registration.create");
  const canImport = can("imports.batch.create");
  const canExport = can("reporting.dataset.export");
  const fieldsForClass = classFields.data?.[form.classCode]?.fields ?? [];
  // Only description, cost, source of funds and notes are common to every class; the rest follows the class's register sheet.
  const use: StandardFieldUse = classFields.data?.[form.classCode]?.standard ?? {};
  const hasClassSection = !!form.classCode && (fieldsForClass.length > 0 || Object.keys(use).length > 0);
  const formOk = form.ownerUnitId && form.classCode && form.description.trim().length >= 2 && Number(form.acquisitionCost) >= 0 && classFieldsComplete(fieldsForClass, attrs) && classFieldsValid(fieldsForClass, attrs);
  const total = q.data?.total ?? 0;
  const pageSize = 50;

  return (
    <>
      <PageHeader
        title="Asset register"
        description="Every county asset with its current value, location and custody."
        actions={
          <div className="flex flex-wrap gap-2">
            {canExport && (
              <Button variant="outline" size="sm" onClick={() => router.push("/reports/assets")}>
                <BarChart2 className="size-4" /> Export
              </Button>
            )}
            {canImport && (
              <Button variant="outline" size="sm" onClick={() => router.push("/admin/imports")}>
                <Upload className="size-4" /> Import
              </Button>
            )}
            {canCreate && (
              <Button onClick={() => setOpenNew(true)}>
                <Plus className="size-4" /> Register asset
              </Button>
            )}
          </div>
        }
      />

      {/* Filter bar */}
      <div className="mb-4 flex flex-wrap gap-2">
        <Input placeholder="Search…" value={filter.q} onChange={(e) => { setFilter({ ...filter, q: e.target.value }); setPage(1); }} className="w-56" />
        <SimpleSelect value={filter.classCode} onChange={(v) => { setFilter({ ...filter, classCode: v }); setPage(1); }}
          options={[{ value: "", label: "All classes" }, ...ASSET_CLASSES]} className="w-48" />
        <SimpleSelect value={filter.ownerId} onChange={(v) => { setFilter({ ...filter, ownerId: v }); setPage(1); }}
          options={[{ value: "", label: "All departments" }, ...owners.data.map((o) => ({ value: o.id, label: o.name }))]} className="w-56" />
        <SimpleSelect value={filter.lifecycleStatus} onChange={(v) => { setFilter({ ...filter, lifecycleStatus: v }); setPage(1); }}
          options={[{ value: "", label: "All statuses" }, { value: "active", label: "Active" }, { value: "disposed", label: "Disposed" }, { value: "written_off", label: "Written off" }]} className="w-44" />
      </div>

      <ResponsiveTable
        rows={q.data?.data ?? []}
        rowKey={(r: any) => r.id}
        columns={[
          { key: "asset_no", label: "Asset no." },
          { key: "description", label: "Description" },
          { key: "class_code", label: "Class", render: (r: any) => ASSET_CLASS_LABEL[r.class_code] ?? r.class_code },
          { key: "owner_name", label: "Department" },
          { key: "acquisition_cost", label: "Cost (KES)", align: "right", render: (r: any) => Number(r.acquisition_cost).toLocaleString("en-KE", { minimumFractionDigits: 2 }) },
          { key: "nbv", label: "NBV (KES)", align: "right", render: (r: any) => Number(r.nbv).toLocaleString("en-KE", { minimumFractionDigits: 2 }) },
          { key: "lifecycle_status", label: "Status", render: (r: any) => <StatusBadge status={r.lifecycle_status} /> },
          { key: "tag_status", label: "Tag", render: (r: any) => <StatusBadge status={r.tag_status} /> },
        ]}
        onRowClick={(r: any) => router.push(`/registers/assets/${r.id}`)}
        empty="No assets found."
      />

      {total > pageSize && (
        <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
          <span>Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <Button size="sm" variant="outline" disabled={page * pageSize >= total} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      )}

      <FormDialog open={openNew} onOpenChange={setOpenNew} title="Register a new asset"
        description={`Start a registration document. It goes to your department approver then to the ${plainName("AMU")} before the asset gets its permanent code.`}
        submitLabel="Save draft" disabled={!formOk}
        onSubmit={async () => {
          const { id } = await api.post<{ id: string }>("/assets/registrations", {
            docType: form.docType, ownerUnitId: form.ownerUnitId, classCode: form.classCode,
            description: form.description, acquisitionCost: form.acquisitionCost,
            acquisitionDate: form.acquisitionDate || null, commissionedDate: form.commissionedDate || null,
            yearOfPurchase: form.yearOfPurchase ? Number(form.yearOfPurchase) : null,
            serialNo: form.serialNo || null, make: form.make || null, model: form.model || null,
            sourceOfFundsId: form.sourceOfFundsId || null, modeOfAcquisitionId: form.modeOfAcquisitionId || null,
            conditionId: form.conditionId || null, notes: form.notes || null,
            attrs: Object.fromEntries(Object.entries(attrs).filter(([, v]) => v.trim() !== "")),
          });
          const failed = await attachFiles("registration", id, files);
          setFiles({});
          if (failed.length) toast.warning(`Draft saved, but ${failed.length === 1 ? failed[0] : `${failed.length} documents`} could not be uploaded. Attach again from the registration page.`);
          else toast.success(Object.values(files).some((l) => l.length) ? "Registration draft saved with its documents." : "Registration draft saved. Attach documents before submitting.");
          qc.invalidateQueries({ queryKey: ["assets"] });
          router.push(`/registers/registrations/${id}`);
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Department" htmlFor="a-owner" required>
            <SimpleSelect id="a-owner" value={form.ownerUnitId} onChange={(v) => setForm({ ...form, ownerUnitId: v })}
              options={owners.data.map((o) => ({ value: o.id, label: o.name }))} placeholder="Choose…" />
          </Field>
          <Field label="Asset class" htmlFor="a-class" required>
            <SimpleSelect id="a-class" value={form.classCode} onChange={(v) => {
                const u = classFields.data?.[v]?.standard ?? {};
                // Clear values for fields the new class does not ask for, so nothing hidden is saved.
                setForm({
                  ...form, classCode: v,
                  ...(!u.serialNo && { serialNo: "" }), ...(!u.makeModel && { make: "", model: "" }),
                  ...(!u.acquisitionDate && { acquisitionDate: "" }), ...(!u.commissionedDate && { commissionedDate: "" }),
                  ...(!u.yearOfPurchase && { yearOfPurchase: "" }), ...(!u.modeOfAcquisition && { modeOfAcquisitionId: "" }),
                  ...(!u.condition && { conditionId: "" }),
                });
                setAttrs({});
                setTouchedAttrs(new Set());
                setFiles({});
              }}
              options={ASSET_CLASSES} placeholder="Choose…" />
          </Field>
          <Field label="Description" htmlFor="a-desc" required className="sm:col-span-2">
            <Input id="a-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <Field label="Acquisition cost (KES)" htmlFor="a-cost" required>
            <Input id="a-cost" type="number" inputMode="decimal" min="0" step="0.01" value={form.acquisitionCost} onChange={(e) => setForm({ ...form, acquisitionCost: e.target.value })} />
          </Field>
          <Field label="Source of funds" htmlFor="a-source">
            <SimpleSelect id="a-source" value={form.sourceOfFundsId} onChange={(v) => setForm({ ...form, sourceOfFundsId: v })}
              options={sources.data?.map((c) => ({ value: c.id, label: c.name })) ?? []} placeholder="Choose…" />
          </Field>

          {hasClassSection && (
            <div className="border-t pt-4 sm:col-span-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {ASSET_CLASS_LABEL[form.classCode] ?? form.classCode} details
              </h3>
            </div>
          )}
          {use.acquisitionDate && (
            <Field label={use.acquisitionDate} htmlFor="a-date">
              <Input id="a-date" type="date" value={form.acquisitionDate} onChange={(e) => setForm({ ...form, acquisitionDate: e.target.value })} />
            </Field>
          )}
          {use.commissionedDate && (
            <Field label={use.commissionedDate} htmlFor="a-comm">
              <Input id="a-comm" type="date" value={form.commissionedDate} onChange={(e) => setForm({ ...form, commissionedDate: e.target.value })} />
            </Field>
          )}
          {use.yearOfPurchase && (
            <Field label={use.yearOfPurchase} htmlFor="a-year">
              <Input id="a-year" type="number" inputMode="numeric" min="1900" max="2100" step="1" value={form.yearOfPurchase} onChange={(e) => setForm({ ...form, yearOfPurchase: e.target.value })} />
            </Field>
          )}
          {use.serialNo && (
            <Field label={use.serialNo} htmlFor="a-serial">
              <Input id="a-serial" value={form.serialNo} onChange={(e) => setForm({ ...form, serialNo: e.target.value })} />
            </Field>
          )}
          {use.makeModel && (
            <>
              <Field label="Make" htmlFor="a-make">
                <Input id="a-make" value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} />
              </Field>
              <Field label="Model" htmlFor="a-model">
                <Input id="a-model" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
              </Field>
            </>
          )}
          {use.modeOfAcquisition && (
            <Field label={use.modeOfAcquisition} htmlFor="a-mode">
              <SimpleSelect id="a-mode" value={form.modeOfAcquisitionId} onChange={(v) => setForm({ ...form, modeOfAcquisitionId: v })}
                options={modes.data?.map((c) => ({ value: c.id, label: c.name })) ?? []} placeholder="Choose…" />
            </Field>
          )}
          {use.condition && (
            <Field label={use.condition} htmlFor="a-cond">
              <SimpleSelect id="a-cond" value={form.conditionId} onChange={(v) => setForm({ ...form, conditionId: v })}
                options={conditions.data?.map((c) => ({ value: c.id, label: c.name })) ?? []} placeholder="Choose…" />
            </Field>
          )}
          <ClassFieldInputs fields={fieldsForClass} values={attrs} onChange={(k, v) => {
            setAttrs((cur) => applyClassFieldChange(fieldsForClass, cur, k, v, touchedAttrs));
            setTouchedAttrs((cur) => new Set(cur).add(k));
          }} />
          {form.classCode && <DocumentSlotsInput slots={classFields.data?.[form.classCode]?.documents ?? []} files={files} onChange={setFiles} />}
        </div>
        <Field label="Notes" htmlFor="a-notes">
          <Input id="a-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
      </FormDialog>
    </>
  );
}
