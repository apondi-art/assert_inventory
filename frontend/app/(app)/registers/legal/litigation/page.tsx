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
import { api } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";

interface DeptOption { id: string; name: string }

interface LitigationRow {
  id: string;
  case_ref: string;
  description: string;
  plaintiff: string;
  claim_amount: string;
  legal_costs_to_date: string;
  next_hearing_date?: string;
  status: string;
}

const STATUS_BADGE: Record<string, string> = {
  active: "bg-blue-100 text-blue-800",
  settled: "bg-green-100 text-green-800",
  dismissed: "bg-muted text-muted-foreground",
  won: "bg-green-100 text-green-800",
  lost: "bg-red-100 text-red-800",
  withdrawn: "bg-muted text-muted-foreground",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function LitigationListPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({
    caseRef: "", description: "", plaintiff: "",
    defendant: "County Government of Kisumu", claimAmount: "",
    nextHearingDate: "", ownerUnitId: "", notes: "",
  });

  const q = useQuery<LitigationRow[]>({
    queryKey: ["legal-litigations"],
    queryFn: () => api.get("/legal/litigations"),
    staleTime: 15_000,
  });

  const deptsQ = useQuery<DeptOption[]>({
    queryKey: ["core-depts"],
    queryFn: () => api.get("/core/org?kind=department"),
    staleTime: 60_000,
  });
  const depts = deptsQ.data ?? [];

  const canCreate = can("registers.legal.create");
  const canImport = can("imports.batch.create") && canCreate;
  const canExport = can("reporting.dataset.export");
  const rows = q.data ?? [];
  const formOk = form.caseRef.trim().length >= 1 && form.description.trim().length >= 2 &&
    form.plaintiff.trim().length >= 2 && Number(form.claimAmount) >= 0 && form.claimAmount !== "";

  return (
    <>
      <PageHeader
        title="Litigation Register"
        description="Court cases and legal proceedings involving the county."
        actions={
          <div className="flex flex-wrap gap-2">
            {canExport && (
              <Button variant="outline" size="sm" onClick={() => router.push("/reports/litigation")}>
                <BarChart2 className="size-4" /> Export
              </Button>
            )}
            {canImport && (
              <Button variant="outline" size="sm" onClick={() => router.push("/admin/imports")}>
                <Upload className="size-4" /> Import
              </Button>
            )}
            {canCreate && (
              <Button onClick={() => { setForm({ caseRef: "", description: "", plaintiff: "", defendant: "County Government of Kisumu", claimAmount: "", nextHearingDate: "", ownerUnitId: "", notes: "" }); setOpenNew(true); }}>
                <Plus className="size-4" /> New Case
              </Button>
            )}
          </div>
        }
      />

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "case_ref", label: "Case ref" },
          { key: "plaintiff", label: "Plaintiff" },
          { key: "claim_amount", label: "Claim (KES)", align: "right", render: (r) => fmt(r.claim_amount) },
          { key: "legal_costs_to_date", label: "Legal costs (KES)", align: "right", render: (r) => fmt(r.legal_costs_to_date) },
          { key: "next_hearing_date", label: "Next hearing", render: (r) => fmtDate(r.next_hearing_date) },
          {
            key: "status",
            label: "Status",
            render: (r) => (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_BADGE[r.status] ?? "bg-muted text-muted-foreground"}`}>
                {r.status}
              </span>
            ),
          },
        ]}
        onRowClick={(r) => router.push(`/registers/legal/litigation/${r.id}`)}
        empty="No litigation cases recorded yet."
      />

      <FormDialog
        open={openNew}
        onOpenChange={setOpenNew}
        title="New Litigation Case"
        description="Record a court case or legal proceeding."
        submitLabel="Create Case"
        disabled={!formOk}
        onSubmit={async () => {
          const created = await api.post<{ id: string }>("/legal/litigations", {
            caseRef: form.caseRef,
            description: form.description,
            plaintiff: form.plaintiff,
            defendant: form.defendant || undefined,
            claimAmount: Number(form.claimAmount),
            nextHearingDate: form.nextHearingDate || null,
            ownerUnitId: form.ownerUnitId || null,
            notes: form.notes || null,
          });
          toast.success("Litigation case created.");
          qc.invalidateQueries({ queryKey: ["legal-litigations"] });
          router.push(`/registers/legal/litigation/${created.id}`);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Case ref" htmlFor="lit-ref" required>
            <Input id="lit-ref" value={form.caseRef} onChange={(e) => setForm({ ...form, caseRef: e.target.value })} placeholder="e.g. HCCC/2026/001" />
          </Field>
          <Field label="Plaintiff" htmlFor="lit-plaintiff" required>
            <Input id="lit-plaintiff" value={form.plaintiff} onChange={(e) => setForm({ ...form, plaintiff: e.target.value })} placeholder="Name of plaintiff" />
          </Field>
          <Field label="Defendant" htmlFor="lit-defendant">
            <Input id="lit-defendant" value={form.defendant} onChange={(e) => setForm({ ...form, defendant: e.target.value })} />
          </Field>
          <Field label="Claim amount (KES)" htmlFor="lit-claim" required>
            <Input id="lit-claim" type="number" min="0" step="0.01" value={form.claimAmount} onChange={(e) => setForm({ ...form, claimAmount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Next hearing date" htmlFor="lit-hearing">
            <Input id="lit-hearing" type="date" value={form.nextHearingDate} onChange={(e) => setForm({ ...form, nextHearingDate: e.target.value })} />
          </Field>
          <Field label="Department" htmlFor="lit-unit">
            <SimpleSelect
              id="lit-unit"
              value={form.ownerUnitId}
              onChange={(v) => setForm({ ...form, ownerUnitId: v })}
              options={depts.map((d) => ({ value: d.id, label: d.name }))}
              placeholder="Choose department…"
            />
          </Field>
        </div>
        <Field label="Description" htmlFor="lit-desc" required>
          <Input id="lit-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Brief description of the case" />
        </Field>
        <Field label="Notes" htmlFor="lit-notes">
          <Input id="lit-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
    </>
  );
}
