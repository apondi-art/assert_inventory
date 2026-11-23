"use client";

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
import { humanize } from "@/lib/format";
import { ASSET_CLASS_OPTIONS } from "@/lib/asset-classes";
import { useCodes } from "@/lib/hooks";

type DeptOption = { id: string; name: string };


export default function CapitalisationsPage() {
  const qc = useQueryClient();
  const [state, setState] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    projectRef: "",
    capitalisationDate: "",
    notes: "",
    // Single line for the create form
    lineDescription: "",
    lineClassCode: "",
    lineOwnerUnitId: "",
    lineAmount: "",
    lineAcquisitionDate: "",
    lineSourceOfFundsId: "",
  });
  const sources = useCodes("source_of_funds");

  const q = useQuery({
    queryKey: ["capitalisations", state, page],
    queryFn: () => api.get<any>("/assets/capitalisations", { state: state || undefined, page, pageSize: 50 }),
    staleTime: 30_000,
  });

  const deptsQ = useQuery<DeptOption[]>({
    queryKey: ["core-departments"],
    queryFn: () => api.get("/core/org?kind=department"),
    staleTime: 300_000,
  });
  const depts = deptsQ.data ?? [];

  const total = q.data?.total ?? 0;
  const pageSize = 50;

  return (
    <>
      <PageHeader
        title="Capitalisations"
        description="Turn completed work-in-progress projects into fixed assets in the register."
        actions={
          <Button onClick={() => setOpen(true)}>New capitalisation</Button>
        }
      />

      <div className="mb-4">
        <SimpleSelect
          aria-label="Filter by state"
          value={state}
          onChange={(v) => { setState(v); setPage(1); }}
          options={[
            { value: "", label: "All states" },
            ...["draft", "submitted", "in_approval", "approved", "posted"].map((s) => ({ value: s, label: humanize(s) })),
          ]}
          className="w-44"
        />
      </div>

      <ResponsiveTable
        rows={q.data?.data ?? []}
        rowKey={(r: any) => r.id}
        columns={[
          { key: "doc_no", label: "Doc no.", render: (r: any) => r.doc_no ?? "DRAFT" },
          { key: "project_ref", label: "Project ref.", render: (r: any) => r.project_ref ?? "—" },
          { key: "capitalisation_date", label: "Date" },
          { key: "state", label: "State", render: (r: any) => <StatusBadge status={r.state} /> },
          { key: "created_at", label: "Created", render: (r: any) => r.created_at?.slice(0, 10) },
        ]}
        empty="No capitalisation documents. Use 'New capitalisation' to turn work in progress into assets."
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

      {/* New capitalisation dialog */}
      <FormDialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setForm({ projectRef: "", capitalisationDate: "", notes: "", lineDescription: "", lineClassCode: "", lineOwnerUnitId: "", lineAmount: "", lineAcquisitionDate: "", lineSourceOfFundsId: "" });
        }}
        title="New capitalisation"
        description="Move the value of a work-in-progress project into one or more fixed assets."
        submitLabel="Create"
        wide
        disabled={!form.capitalisationDate || !form.lineDescription || !form.lineClassCode || !form.lineAmount}
        onSubmit={async () => {
          await api.post("/assets/capitalisations", {
            projectRef: form.projectRef || null,
            capitalisationDate: form.capitalisationDate,
            notes: form.notes || null,
            lines: [{
              description: form.lineDescription,
              classCode: form.lineClassCode,
              ownerUnitId: form.lineOwnerUnitId || null,
              amount: form.lineAmount,
              acquisitionDate: form.lineAcquisitionDate || null,
              sourceOfFundsId: form.lineSourceOfFundsId || null,
            }],
          });
          toast.success("Capitalisation created");
          qc.invalidateQueries({ queryKey: ["capitalisations"] });
        }}
      >
        <Field label="Project reference" htmlFor="cap-ref">
          <Input id="cap-ref" value={form.projectRef} onChange={(e) => setForm({ ...form, projectRef: e.target.value })} placeholder="WIP project reference" />
        </Field>
        <Field label="Capitalisation date" htmlFor="cap-date" required>
          <Input id="cap-date" type="date" value={form.capitalisationDate} onChange={(e) => setForm({ ...form, capitalisationDate: e.target.value })} />
        </Field>
        <Field label="Notes" htmlFor="cap-notes">
          <Input id="cap-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
        <hr />
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Asset line</p>
        <Field label="Description" htmlFor="cap-ldesc" required>
          <Input id="cap-ldesc" value={form.lineDescription} onChange={(e) => setForm({ ...form, lineDescription: e.target.value })} placeholder="Asset description" />
        </Field>
        <Field label="Asset class" htmlFor="cap-lclass" required>
          <SimpleSelect
            id="cap-lclass"
            value={form.lineClassCode}
            onChange={(v) => setForm({ ...form, lineClassCode: v })}
            options={ASSET_CLASS_OPTIONS.filter((c) => c.value !== "WIP").map((c) => ({ value: c.value, label: c.label }))}
            placeholder="Choose an asset class"
          />
        </Field>
        <Field label="Owning department" htmlFor="cap-lunit">
          <SimpleSelect
            id="cap-lunit"
            value={form.lineOwnerUnitId}
            onChange={(v) => setForm({ ...form, lineOwnerUnitId: v })}
            options={depts.map((d) => ({ value: d.id, label: d.name }))}
            placeholder={deptsQ.isLoading ? "Loading departments…" : "Choose a department"}
          />
        </Field>
        <Field label="Amount (KES)" htmlFor="cap-lamount" required>
          <Input id="cap-lamount" value={form.lineAmount} onChange={(e) => setForm({ ...form, lineAmount: e.target.value })} placeholder="e.g. 1250000.00" />
        </Field>
        <Field label="Source of funds" htmlFor="cap-lsource" hint="Leave empty to take the project's source when the project is closed against this capitalisation.">
          <SimpleSelect
            id="cap-lsource"
            value={form.lineSourceOfFundsId}
            onChange={(v) => setForm({ ...form, lineSourceOfFundsId: v })}
            options={sources.data?.map((c) => ({ value: c.id, label: c.name })) ?? []}
            placeholder="Choose source…"
          />
        </Field>
        <Field label="Acquisition date" htmlFor="cap-lacqdate">
          <Input id="cap-lacqdate" type="date" value={form.lineAcquisitionDate} onChange={(e) => setForm({ ...form, lineAcquisitionDate: e.target.value })} />
        </Field>
      </FormDialog>
    </>
  );
}
