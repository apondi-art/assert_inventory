"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useAssetOptions, useOwners } from "@/lib/hooks";
import { SubmitDraftButton } from "@/components/assets/submit-draft";
import { PageHeader } from "@/components/patterns/page-header";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { SimpleSelect } from "@/components/ui/simple-select";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { api } from "@/lib/api";
import { RecordDialog } from "@/components/patterns/record-dialog";
import { RecordFooter } from "@/components/assets/record-footer";
import { expand } from "@/lib/abbreviations";

export default function OwnerChangesPage() {
  const qc = useQueryClient();
  const [sel, setSel] = useState<any>(null);
  const assets = useAssetOptions();
  const owners = useOwners();
  const [state, setState] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ assetId: "", toUnitId: "", reason: "", notes: "" });

  const q = useQuery({
    queryKey: ["owner-changes", state, page],
    queryFn: () => api.get<any>("/assets/owner-changes", { state: state || undefined, page, pageSize: 50 }),
    staleTime: 30_000,
  });

  const total = q.data?.total ?? 0;
  const pageSize = 50;

  return (
    <>
      <PageHeader
        title="Owner changes"
        description={`${expand("OWN")} — Requests to transfer asset ownership to another department.`}
        actions={
          <Button onClick={() => setOpen(true)}>New request</Button>
        }
      />

      <div className="mb-4">
        <SimpleSelect
          value={state}
          onChange={(v) => { setState(v); setPage(1); }}
          options={[
            { value: "", label: "All states" },
            ...["draft", "submitted", "in_approval", "approved", "posted"].map((s) => ({ value: s, label: s })),
          ]}
          className="w-44"
        />
      </div>

      <ResponsiveTable
        rows={q.data?.data ?? []}
        rowKey={(r: any) => r.id}
        columns={[
          { key: "doc_no", label: "Doc no.", render: (r: any) => r.doc_no ?? "DRAFT" },
          { key: "asset_no", label: "Asset", render: (r: any) => `${r.asset_no ?? "—"} — ${r.asset_description ?? ""}` },
          { key: "from_unit_name", label: "From dept.", render: (r: any) => r.from_unit_name ?? "—" },
          { key: "to_unit_name", label: "To dept.", render: (r: any) => r.to_unit_name ?? "—" },
          { key: "reason", label: "Reason" },
          { key: "state", label: "State", render: (r: any) => <StatusBadge status={r.state} /> },
          { key: "created_at", label: "Created", render: (r: any) => r.created_at?.slice(0, 10) },
        ]}
        onRowClick={setSel}
        actions={(r: any) => ["draft", "returned"].includes(r.state) ? <SubmitDraftButton type="OWN" id={r.id} queryKey={["owner-changes"]} /> : null}
        empty="No owner change requests."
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

      <RecordDialog
        open={!!sel} onOpenChange={(o) => !o && setSel(null)}
        title={sel?.doc_no ?? "Owner change"} status={sel && <StatusBadge status={sel.state} />}
        description="Request to move an asset to another owning department."
        fields={sel ? [
          { label: "Asset", value: `${sel.asset_no ?? "—"} — ${sel.asset_description ?? ""}`, wide: true },
          { label: "From department", value: sel.from_unit_name }, { label: "To department", value: sel.to_unit_name },
          { label: "Reason", value: sel.reason, wide: true }, { label: "Notes", value: sel.notes, wide: true },
          { label: "Created", value: sel.created_at?.slice(0, 10) },
        ] : []}
        footer={sel && <RecordFooter assetId={sel.asset_id} workflowInstanceId={sel.workflow_instance_id} submit={{ type: "OWN", id: sel.id, queryKey: ["owner-changes"], draft: ["draft", "returned"].includes(sel.state), onDone: () => setSel(null) }} />}
      />

      <FormDialog
        open={open}
        onOpenChange={(o) => { setOpen(o); if (!o) setForm({ assetId: "", toUnitId: "", reason: "", notes: "" }); }}
        title="New owner change request"
        description="Initiate a workflow to transfer asset ownership to another department."
        submitLabel="Create"
        disabled={!form.assetId || !form.toUnitId || !form.reason}
        onSubmit={async () => {
          await api.post("/assets/owner-changes", {
            assetId: form.assetId,
            toUnitId: form.toUnitId,
            reason: form.reason,
            notes: form.notes || null,
          });
          toast.success("Owner change request saved. Submit it for approval from the list.");
          qc.invalidateQueries({ queryKey: ["owner-changes"] });
        }}
      >
        <Field label="Asset" htmlFor="own-asset" required>
          <SearchableSelect id="own-asset" value={form.assetId} onChange={(v) => setForm({ ...form, assetId: v })} options={assets.options} placeholder="Search by asset no. or description" />
        </Field>
        <Field label="New owning department" htmlFor="own-unit" required>
          <SearchableSelect id="own-unit" value={form.toUnitId} onChange={(v) => setForm({ ...form, toUnitId: v })} options={owners.data.map((o) => ({ value: o.id, label: o.name }))} placeholder="Choose a department" />
        </Field>
        <Field label="Reason" htmlFor="own-reason" required>
          <Input id="own-reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Reason for ownership change" />
        </Field>
        <Field label="Notes" htmlFor="own-notes">
          <Input id="own-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
      </FormDialog>
    </>
  );
}
