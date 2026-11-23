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
import { AssetPicker } from "@/components/patterns/pickers";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";

const money = (v: unknown) =>
  v == null ? "—" : Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

export default function LeasesPage() {
  const qc = useQueryClient();
  const [state, setState] = useState("");
  const [leaseType, setLeaseType] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    leaseType: "in",
    assetId: "",
    ownerUnitId: "",
    lessorName: "",
    lesseeName: "",
    startDate: "",
    endDate: "",
    annualRent: "",
    description: "",
    notes: "",
  });

  const q = useQuery({
    queryKey: ["leases", state, leaseType, page],
    queryFn: () => api.get<any>("/assets/leases", {
      state: state || undefined,
      leaseType: leaseType || undefined,
      page,
      pageSize: 50,
    }),
    staleTime: 30_000,
  });

  const deptsQ = useQuery<{ id: string; name: string }[]>({
    queryKey: ["core-depts"],
    queryFn: () => api.get("/core/org?kind=department"),
    staleTime: 60_000,
  });
  const depts = deptsQ.data ?? [];

  const total = q.data?.total ?? 0;
  const pageSize = 50;

  return (
    <>
      <PageHeader
        title="Leases"
        description="County lease agreements, both leased in and leased out."
        actions={
          <Button onClick={() => setOpen(true)}>New lease</Button>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <SimpleSelect
          value={state}
          onChange={(v) => { setState(v); setPage(1); }}
          options={[
            { value: "", label: "All states" },
            ...["draft", "submitted", "in_approval", "approved", "posted"].map((s) => ({ value: s, label: s })),
          ]}
          className="w-44"
        />
        <SimpleSelect
          value={leaseType}
          onChange={(v) => { setLeaseType(v); setPage(1); }}
          options={[
            { value: "", label: "All types" },
            { value: "in", label: "Lease in" },
            { value: "out", label: "Lease out" },
          ]}
          className="w-36"
        />
      </div>

      <ResponsiveTable
        rows={q.data?.data ?? []}
        rowKey={(r: any) => r.id}
        columns={[
          { key: "doc_no", label: "Doc no.", render: (r: any) => r.doc_no ?? "DRAFT" },
          { key: "lease_type", label: "Type", render: (r: any) => <StatusBadge status={r.lease_type === "in" ? "lease-in" : "lease-out"} /> },
          { key: "description", label: "Description" },
          { key: "owner_unit_name", label: "Department", render: (r: any) => r.owner_unit_name ?? "—" },
          { key: "asset_id", label: "Asset ID", render: (r: any) => r.asset_id ? <span className="font-mono text-xs">{r.asset_id}</span> : "—" },
          { key: "lessor_name", label: "Lessor", render: (r: any) => r.lessor_name ?? "—" },
          { key: "lessee_name", label: "Lessee", render: (r: any) => r.lessee_name ?? "—" },
          { key: "start_date", label: "Start", render: (r: any) => formatDate(r.start_date) },
          { key: "end_date", label: "End", render: (r: any) => r.end_date ?? "—" },
          { key: "annual_rent", label: "Annual rent (KES)", align: "right", render: (r: any) => money(r.annual_rent) },
          { key: "state", label: "State", render: (r: any) => <StatusBadge status={r.state} /> },
        ]}
        empty="No lease records found."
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

      {/* New lease dialog */}
      <FormDialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setForm({ leaseType: "in", assetId: "", ownerUnitId: "", lessorName: "", lesseeName: "", startDate: "", endDate: "", annualRent: "", description: "", notes: "" });
        }}
        title="New lease"
        description="Record a lease agreement."
        submitLabel="Create"
        disabled={!form.startDate || !form.description || (!form.ownerUnitId && !form.assetId)}
        onSubmit={async () => {
          await api.post("/assets/leases", {
            leaseType: form.leaseType,
            assetId: form.assetId || null,
            ownerUnitId: form.ownerUnitId || null,
            lessorName: form.lessorName || null,
            lesseeName: form.lesseeName || null,
            startDate: form.startDate,
            endDate: form.endDate || null,
            annualRent: form.annualRent || null,
            description: form.description,
            notes: form.notes || null,
          });
          toast.success("Lease created");
          qc.invalidateQueries({ queryKey: ["leases"] });
        }}
      >
        <Field label="Lease type" htmlFor="lse-type" required>
          <SimpleSelect
            id="lse-type"
            value={form.leaseType}
            onChange={(v) => setForm({ ...form, leaseType: v })}
            options={[{ value: "in", label: "Lease in (county takes lease)" }, { value: "out", label: "Lease out (county grants lease)" }]}
          />
        </Field>
        <Field label="Description" htmlFor="lse-desc" required>
          <Input id="lse-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Lease description" />
        </Field>
        <Field label="Department" htmlFor="lse-unit" required={!form.assetId}>
          <SimpleSelect
            id="lse-unit"
            value={form.ownerUnitId}
            onChange={(v) => setForm({ ...form, ownerUnitId: v })}
            options={depts.map((d) => ({ value: d.id, label: d.name }))}
            placeholder={form.assetId ? "The asset's department" : "Choose department…"}
          />
        </Field>
        {form.leaseType === "out" && (
          <Field label="Asset being leased out" htmlFor="lse-asset">
            <AssetPicker id="lse-asset" value={form.assetId} onChange={(v) => setForm({ ...form, assetId: v })} />
          </Field>
        )}
        {form.leaseType === "in" && (
          <Field label="Lessor name" htmlFor="lse-lessor">
            <Input id="lse-lessor" value={form.lessorName} onChange={(e) => setForm({ ...form, lessorName: e.target.value })} placeholder="Name of lessor" />
          </Field>
        )}
        {form.leaseType === "out" && (
          <Field label="Lessee name" htmlFor="lse-lessee">
            <Input id="lse-lessee" value={form.lesseeName} onChange={(e) => setForm({ ...form, lesseeName: e.target.value })} placeholder="Name of lessee" />
          </Field>
        )}
        <Field label="Start date" htmlFor="lse-start" required>
          <Input id="lse-start" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
        </Field>
        <Field label="End date" htmlFor="lse-end">
          <Input id="lse-end" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
        </Field>
        <Field label="Annual rent (KES)" htmlFor="lse-rent">
          <Input id="lse-rent" value={form.annualRent} onChange={(e) => setForm({ ...form, annualRent: e.target.value })} placeholder="e.g. 500000.00" />
        </Field>
        <Field label="Notes" htmlFor="lse-notes">
          <Input id="lse-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
      </FormDialog>
    </>
  );
}
