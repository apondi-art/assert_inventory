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
import { expand } from "@/lib/abbreviations";
import { formatDate } from "@/lib/format";

export default function OwnerChangesPage() {
  const qc = useQueryClient();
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
          { key: "asset_id", label: "Asset ID", render: (r: any) => <span className="font-mono text-xs">{r.asset_id}</span> },
          { key: "from_unit_id", label: "From dept.", render: (r: any) => <span className="font-mono text-xs">{r.from_unit_id ?? "—"}</span> },
          { key: "to_unit_id", label: "To dept.", render: (r: any) => <span className="font-mono text-xs">{r.to_unit_id}</span> },
          { key: "reason", label: "Reason" },
          { key: "state", label: "State", render: (r: any) => <StatusBadge status={r.state} /> },
          { key: "created_at", label: "Created", render: (r: any) => formatDate(r.created_at) },
        ]}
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
          toast.success("Owner change request created — submit via Approvals");
          qc.invalidateQueries({ queryKey: ["owner-changes"] });
        }}
      >
        <Field label="Asset ID" htmlFor="own-asset" required>
          <Input id="own-asset" value={form.assetId} onChange={(e) => setForm({ ...form, assetId: e.target.value })} placeholder="Asset UUID" />
        </Field>
        <Field label="New owner unit ID" htmlFor="own-unit" required>
          <Input id="own-unit" value={form.toUnitId} onChange={(e) => setForm({ ...form, toUnitId: e.target.value })} placeholder="Department UUID" />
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
