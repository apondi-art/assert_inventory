"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/patterns/page-header";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { AssetPicker } from "@/components/patterns/pickers";
import { api } from "@/lib/api";
import { RecordDialog } from "@/components/patterns/record-dialog";
import { RecordFooter } from "@/components/assets/record-footer";
import { formatDate } from "@/lib/format";
import { RecordAttachments } from "@/components/patterns/attachments";

const money = (v: unknown) =>
  v == null ? "—" : Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

export default function MaintenanceLogsPage() {
  const qc = useQueryClient();
  const [sel, setSel] = useState<any>(null);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    assetId: "", maintenanceDate: "", description: "", cost: "", contractor: "", notes: "",
  });

  const q = useQuery({
    queryKey: ["maintenance-logs-all", page],
    queryFn: () => api.get<any>("/assets/maintenance-logs", { page, pageSize: 50 }),
    staleTime: 30_000,
  });

  const total = q.data?.total ?? 0;
  const pageSize = 50;

  return (
    <>
      <PageHeader
        title="Maintenance log"
        description="Routine maintenance and repair history across all assets."
        actions={
          <Button onClick={() => setOpen(true)}>Add entry</Button>
        }
      />

      <ResponsiveTable
        rows={q.data?.data ?? []}
        rowKey={(r: any) => r.id}
        columns={[
          { key: "maintenance_date", label: "Date", render: (r: any) => formatDate(r.maintenance_date) },
          { key: "asset_no", label: "Asset", render: (r: any) => `${r.asset_no ?? "—"} — ${r.asset_description ?? ""}` },
          { key: "description", label: "Description" },
          { key: "contractor", label: "Contractor", render: (r: any) => r.contractor ?? "—" },
          { key: "cost", label: "Cost (KES)", align: "right", render: (r: any) => money(r.cost) },
          { key: "created_at", label: "Logged", render: (r: any) => formatDate(r.created_at) },
        ]}
        onRowClick={setSel}
        empty="No maintenance log entries."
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

      <FormDialog
        open={open}
        onOpenChange={(o) => { setOpen(o); if (!o) setForm({ assetId: "", maintenanceDate: "", description: "", cost: "", contractor: "", notes: "" }); }}
        title="Add maintenance entry"
        description="Log a routine maintenance or repair event."
        submitLabel="Save"
        disabled={!form.assetId || !form.maintenanceDate || !form.description}
        onSubmit={async () => {
          await api.post("/assets/maintenance-logs", {
            assetId: form.assetId,
            maintenanceDate: form.maintenanceDate,
            description: form.description,
            cost: form.cost || null,
            contractor: form.contractor || null,
            notes: form.notes || null,
          });
          toast.success("Maintenance entry added");
          qc.invalidateQueries({ queryKey: ["maintenance-logs-all"] });
        }}
      >
        <Field label="Asset" htmlFor="ml-asset" required>
          <AssetPicker id="ml-asset" value={form.assetId} onChange={(v) => setForm({ ...form, assetId: v })} />
        </Field>
        <Field label="Maintenance date" htmlFor="ml-date" required>
          <Input id="ml-date" type="date" value={form.maintenanceDate} onChange={(e) => setForm({ ...form, maintenanceDate: e.target.value })} />
        </Field>
        <Field label="Description" htmlFor="ml-desc" required>
          <Input id="ml-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What was done" />
        </Field>
        <Field label="Contractor" htmlFor="ml-contractor">
          <Input id="ml-contractor" value={form.contractor} onChange={(e) => setForm({ ...form, contractor: e.target.value })} />
        </Field>
        <Field label="Cost (KES)" htmlFor="ml-cost">
          <Input id="ml-cost" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} placeholder="e.g. 15000.00" />
        </Field>
        <Field label="Notes" htmlFor="ml-notes">
          <Input id="ml-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
      </FormDialog>

      <RecordDialog
        open={!!sel} onOpenChange={(o) => !o && setSel(null)}
        title="Maintenance entry" description="Routine maintenance or repair logged against an asset."
        fields={sel ? [
          { label: "Asset", value: `${sel.asset_no ?? "—"} — ${sel.asset_description ?? ""}`, wide: true },
          { label: "Date", value: ((v?: string | null) => (v ? formatDate(v) : null))(sel.maintenance_date) }, { label: "Cost (KES)", value: money(sel.cost) },
          { label: "Contractor", value: sel.contractor }, { label: "Logged", value: formatDate(sel.created_at) },
          { label: "What was done", value: sel.description, wide: true }, { label: "Notes", value: sel.notes, wide: true },
        ] : []}
        footer={sel && <RecordFooter assetId={sel.asset_id} />}
      >
        {sel && <RecordAttachments ownerType="assets.maintenance_log" ownerId={sel.id} attach={["assets.registration.create"]} hint="Job card, invoice, before and after photos." />}
      </RecordDialog>
    </>
  );
}
