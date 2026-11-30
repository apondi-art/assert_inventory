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
import { useCodes } from "@/lib/hooks";

interface DeptOption { id: string; name: string }
interface ProjectRow {
  id: string;
  doc_no?: string;
  name: string;
  project_type: string;
  owner_unit_name?: string;
  source_of_funds_name?: string;
  contractor_name?: string;
  contract_amount: string;
  wip_balance: string;
  physical_progress_pct: string;
  state: string;
  expected_completion_date?: string;
}

const STATE_BADGE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  submitted: "bg-blue-100 text-blue-800",
  in_approval: "bg-amber-100 text-amber-800",
  approved: "bg-sky-100 text-sky-800",
  active: "bg-green-100 text-green-800",
  stalled: "bg-orange-100 text-orange-800",
  capitalised: "bg-purple-100 text-purple-800",
  written_off: "bg-red-100 text-red-800",
  cancelled: "bg-muted text-muted-foreground",
  returned: "bg-orange-100 text-orange-800",
  rejected: "bg-red-100 text-red-800",
};

const PROJECT_TYPE_LABELS: Record<string, string> = {
  road: "Road",
  building: "Building",
  borehole: "Borehole",
  bridge: "Bridge",
  other: "Other",
};

export default function ProjectsListPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();

  const [openNew, setOpenNew] = useState(false);
  const [form, setForm] = useState({
    name: "",
    projectType: "road" as "road" | "building" | "borehole" | "bridge" | "other",
    ownerUnitId: "",
    location: "",
    contractorName: "",
    contractRef: "",
    contractAmount: "",
    nextYearCommitments: "",
    classTransferredTo: "",
    sourceOfFundsId: "",
    startDate: "",
    expectedCompletionDate: "",
    description: "",
    notes: "",
  });

  const projectsQ = useQuery<ProjectRow[]>({
    queryKey: ["projects"],
    queryFn: () => api.get("/projects"),
    staleTime: 15_000,
  });

  const deptsQ = useQuery<DeptOption[]>({
    queryKey: ["core-departments"],
    queryFn: () => api.get("/core/org?kind=department"),
    staleTime: 300_000,
  });

  const sources = useCodes("source_of_funds");
  const canCreate = can("projects.wip.create");
  const canImport = can("imports.batch.create") && canCreate;
  const canExport = can("reporting.dataset.export");
  const projects = projectsQ.data ?? [];
  const depts = deptsQ.data ?? [];

  const formOk = form.name.trim().length >= 2 && !!form.projectType && !!form.ownerUnitId;

  return (
    <>
      <PageHeader
        title="Work-in-progress projects"
        description="Track construction costs for roads, buildings, boreholes and other works until they are capitalised into the asset register."
        actions={
          <div className="flex flex-wrap gap-2">
            {canExport && (
              <Button variant="outline" size="sm" onClick={() => router.push("/reports/wip_projects")}>
                <BarChart2 className="size-4" /> Export
              </Button>
            )}
            {canImport && (
              <Button variant="outline" size="sm" onClick={() => router.push("/admin/imports")}>
                <Upload className="size-4" /> Import
              </Button>
            )}
            {canCreate && (
              <Button
                onClick={() => {
                  setForm({
                    name: "",
                    projectType: "road",
                    ownerUnitId: "",
                    location: "",
                    contractorName: "",
                    contractRef: "",
                    contractAmount: "",
                    nextYearCommitments: "",
                    classTransferredTo: "",
                    sourceOfFundsId: "",
                    startDate: "",
                    expectedCompletionDate: "",
                    description: "",
                    notes: "",
                  });
                  setOpenNew(true);
                }}
              >
                <Plus className="size-4" /> New Project
              </Button>
            )}
          </div>
        }
      />

      <ResponsiveTable
        rows={projects}
        rowKey={(r) => r.id}
        columns={[
          {
            key: "doc_no",
            label: "Project no.",
            render: (r) => (
              <span className="font-mono text-sm">
                {r.doc_no ?? <span className="text-muted-foreground italic">Draft</span>}
              </span>
            ),
          },
          { key: "name", label: "Name" },
          {
            key: "project_type",
            label: "Type",
            render: (r) => PROJECT_TYPE_LABELS[r.project_type] ?? r.project_type,
          },
          {
            key: "owner_unit_name",
            label: "Department",
            render: (r) => r.owner_unit_name ?? "—",
          },
          {
            key: "source_of_funds_name",
            label: "Source of funds",
            render: (r) => r.source_of_funds_name ?? "—",
          },
          {
            key: "contract_amount",
            label: "Contract amount (KES)",
            align: "right",
            render: (r) =>
              Number(r.contract_amount).toLocaleString(undefined, { minimumFractionDigits: 2 }),
          },
          {
            key: "wip_balance",
            label: "Work-in-progress balance (KES)",
            align: "right",
            render: (r) =>
              Number(r.wip_balance).toLocaleString(undefined, { minimumFractionDigits: 2 }),
          },
          {
            key: "physical_progress_pct",
            label: "Physical %",
            align: "right",
            render: (r) => `${Number(r.physical_progress_pct).toFixed(1)}%`,
          },
          {
            key: "state",
            label: "State",
            render: (r) => (
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[r.state] ?? "bg-muted text-muted-foreground"}`}
              >
                {r.state.replace(/_/g, " ")}
              </span>
            ),
          },
        ]}
        onRowClick={(r) => router.push(`/registers/projects/${r.id}`)}
        empty="No WIP projects yet. Click 'New Project' to open one."
      />

      <FormDialog
        open={openNew}
        onOpenChange={setOpenNew}
        title="New WIP Project"
        description="Open a construction or development project to track its costs until capitalisation."
        submitLabel="Create project"
        disabled={!formOk}
        onSubmit={async () => {
          const created = await api.post<{ id: string }>("/projects", {
            name: form.name,
            projectType: form.projectType,
            ownerUnitId: form.ownerUnitId || null,
            location: form.location || null,
            contractorName: form.contractorName || null,
            contractRef: form.contractRef || null,
            contractAmount: form.contractAmount ? Number(form.contractAmount) : 0,
            nextYearCommitments: form.nextYearCommitments ? Number(form.nextYearCommitments) : null,
            classTransferredTo: form.classTransferredTo || null,
            sourceOfFundsId: form.sourceOfFundsId || null,
            startDate: form.startDate || null,
            expectedCompletionDate: form.expectedCompletionDate || null,
            description: form.description || null,
            notes: form.notes || null,
          });
          toast.success("Project created.");
          qc.invalidateQueries({ queryKey: ["projects"] });
          router.push(`/registers/projects/${created.id}`);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Project name" htmlFor="proj-name" required className="sm:col-span-2">
            <Input
              id="proj-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Upgrading of Kisumu-Ahero Road"
            />
          </Field>

          <Field label="Project type" htmlFor="proj-type" required>
            <SimpleSelect
              id="proj-type"
              value={form.projectType}
              onChange={(v) =>
                setForm({
                  ...form,
                  projectType: v as "road" | "building" | "borehole" | "bridge" | "other",
                })
              }
              options={[
                { value: "road", label: "Road" },
                { value: "building", label: "Building" },
                { value: "borehole", label: "Borehole" },
                { value: "bridge", label: "Bridge" },
                { value: "other", label: "Other" },
              ]}
              placeholder="Choose type…"
            />
          </Field>

          <Field label="Responsible department" htmlFor="proj-dept" required>
            <SimpleSelect
              id="proj-dept"
              value={form.ownerUnitId}
              onChange={(v) => setForm({ ...form, ownerUnitId: v })}
              options={depts.map((d) => ({ value: d.id, label: d.name }))}
              placeholder="Choose department…"
            />
          </Field>

          <Field label="Main source of funds" htmlFor="proj-source" hint="Cost lines use this unless you pick another source on the line.">
            <SimpleSelect
              id="proj-source"
              value={form.sourceOfFundsId}
              onChange={(v) => setForm({ ...form, sourceOfFundsId: v })}
              options={sources.data?.map((c) => ({ value: c.id, label: c.name })) ?? []}
              placeholder="Choose source…"
            />
          </Field>

          <Field label="Contractor name" htmlFor="proj-contractor">
            <Input
              id="proj-contractor"
              value={form.contractorName}
              onChange={(e) => setForm({ ...form, contractorName: e.target.value })}
              placeholder="e.g. ABC Construction Ltd"
            />
          </Field>

          <Field label="Contract / LPO reference" htmlFor="proj-contract-ref">
            <Input
              id="proj-contract-ref"
              value={form.contractRef}
              onChange={(e) => setForm({ ...form, contractRef: e.target.value })}
              placeholder="e.g. KSM/INFRA/2026/001"
            />
          </Field>

          <Field label="Contract amount (KES)" htmlFor="proj-amount">
            <Input
              id="proj-amount"
              type="number"
              min="0"
              step="0.01"
              value={form.contractAmount}
              onChange={(e) => setForm({ ...form, contractAmount: e.target.value })}
              placeholder="e.g. 5000000"
            />
          </Field>

          <Field label="Project location" htmlFor="proj-location">
            <Input
              id="proj-location"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="e.g. Kombewa Sub-county, Muhoroni Ward"
            />
          </Field>

          <Field label="Next-year commitments (KES)" htmlFor="proj-commitments">
            <Input
              id="proj-commitments"
              type="number"
              min="0"
              step="0.01"
              value={form.nextYearCommitments}
              onChange={(e) => setForm({ ...form, nextYearCommitments: e.target.value })}
              placeholder="e.g. 2000000"
            />
          </Field>

          <Field label="Class transferred to" htmlFor="proj-class" className="sm:col-span-2">
            <Input
              id="proj-class"
              value={form.classTransferredTo}
              onChange={(e) => setForm({ ...form, classTransferredTo: e.target.value })}
              placeholder="e.g. BLDG — completed and capitalised"
            />
          </Field>

          <Field label="Start date" htmlFor="proj-start">
            <Input
              id="proj-start"
              type="date"
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            />
          </Field>

          <Field label="Expected completion date" htmlFor="proj-end">
            <Input
              id="proj-end"
              type="date"
              value={form.expectedCompletionDate}
              onChange={(e) => setForm({ ...form, expectedCompletionDate: e.target.value })}
            />
          </Field>

          <Field label="Description" htmlFor="proj-desc" className="sm:col-span-2">
            <Input
              id="proj-desc"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Brief description of the works"
            />
          </Field>

          <Field label="Notes" htmlFor="proj-notes" className="sm:col-span-2">
            <Input
              id="proj-notes"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Optional remarks"
            />
          </Field>
        </div>
      </FormDialog>
    </>
  );
}
