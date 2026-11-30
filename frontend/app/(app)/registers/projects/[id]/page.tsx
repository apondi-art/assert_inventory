"use client";

import { use, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, Plus, AlertCircle, CheckCircle2, Send, Paperclip,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";
import { ApprovalStatus } from "@/components/workflow/approval-status";
import { SimpleSelect } from "@/components/ui/simple-select";
import { useCodes } from "@/lib/hooks";
import { CodeValuePicker } from "@/components/patterns/pickers";
import { AttachmentPicker, RecordAttachments, attachAfterCreate } from "@/components/patterns/attachments";
import { RecordDialog } from "@/components/patterns/record-dialog";

interface CostRow {
  id: string;
  doc_no?: string;
  state: string;
  certificate_no?: string;
  cost_date: string;
  amount: string;
  description: string;
  source_of_funds_id?: string | null;
  source_of_funds_name?: string | null;
  notes?: string;
}

interface FundingRow {
  source_of_funds_id: string | null;
  source_of_funds_name: string;
  posted: string;
  pending: string;
}

interface ProjectDetail {
  id: string;
  doc_no?: string;
  state: string;
  name: string;
  project_type: string;
  owner_unit_name?: string;
  contractor_name?: string;
  contract_ref?: string;
  contract_amount: string;
  wip_balance: string;
  physical_progress_pct: string;
  start_date?: string;
  expected_completion_date?: string;
  last_progress_update?: string;
  description?: string;
  notes?: string;
  workflow_instance_id?: string;
  source_of_funds_id?: string | null;
  source_of_funds_name?: string | null;
  costs: CostRow[];
  funding: FundingRow[];
}

const PROJECT_TYPE_LABELS: Record<string, string> = {
  road: "Road",
  building: "Building",
  borehole: "Borehole",
  bridge: "Bridge",
  other: "Other",
};

const kes = (v: string | number) => Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const EDITABLE_PROJECT = ["draft", "returned"];
const ACTIVE_PROJECT = ["approved", "active"];

export default function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();

  const [openCost, setOpenCost] = useState(false);
  const [costFiles, setCostFiles] = useState<File[]>([]);
  const [docsFor, setDocsFor] = useState<CostRow | null>(null);
  const [costForm, setCostForm] = useState({
    certificateNo: "",
    costDate: "",
    amount: "",
    description: "",
    sourceOfFundsId: "",
    notes: "",
  });
  const sources = useCodes("source_of_funds");
  const [openSource, setOpenSource] = useState(false);
  const [newSource, setNewSource] = useState("");
  const [progressPct, setProgressPct] = useState("");
  const [progressNotes, setProgressNotes] = useState("");
  const [dialog, setDialog] = useState<null | "submit">(null);

  const q = useQuery<ProjectDetail>({
    queryKey: ["project", id],
    queryFn: () => api.get(`/projects/${id}`),
    staleTime: 15_000,
  });

  const submit = useMutation({
    mutationFn: () => api.post(`/workflow/documents/WOP/${id}/submit`, {}, { idempotent: true }),
    onSuccess: () => {
      toast.success("Submitted for approval");
      qc.invalidateQueries({ queryKey: ["project", id] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const saveProgress = useMutation({
    mutationFn: () =>
      api.post(`/projects/${id}/progress`, {
        physicalProgressPct: Number(progressPct),
        notes: progressNotes || null,
      }),
    onSuccess: () => {
      toast.success("Progress updated");
      qc.invalidateQueries({ queryKey: ["project", id] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const project = q.data;
  const canCreate = can("projects.wip.create");
  const isEditable = project && EDITABLE_PROJECT.includes(project.state);
  const isActive = project && ACTIVE_PROJECT.includes(project.state);
  const canSubmit = isEditable && canCreate;
  const isPending = project && ["submitted", "in_approval"].includes(project.state);

  const costFormOk =
    !!costForm.description.trim() &&
    Number(costForm.amount) > 0;

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!project) return <div className="p-8 text-destructive">Project not found.</div>;

  return (
    <>
      <div className="mb-4">
        <Link
          href="/registers/projects"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> WIP Projects
        </Link>
      </div>

      <PageHeader
        title={project.doc_no ?? "Draft Project"}
        description={`${project.name} · ${PROJECT_TYPE_LABELS[project.project_type] ?? project.project_type}`}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={project.state} />
            {canSubmit && (
              <Button onClick={() => setDialog("submit")}>
                <Send className="size-4" /> Submit for approval
              </Button>
            )}
          </div>
        }
      />

      {/* Pending banner */}
      {isPending && <ApprovalStatus instanceId={project.workflow_instance_id} fallback="Waiting for the Departmental Accounting Officer to approve the project." />}

      {/* Approved/active banner */}
      {project.state === "active" && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-700">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          Project is active. Add contractor certificates and cost postings below.
        </div>
      )}

      {/* Project header metadata */}
      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div>
          <div className="text-xs text-muted-foreground">Type</div>
          <div className="font-medium">{PROJECT_TYPE_LABELS[project.project_type] ?? project.project_type}</div>
        </div>
        {project.owner_unit_name && (
          <div>
            <div className="text-xs text-muted-foreground">Department</div>
            <div>{project.owner_unit_name}</div>
          </div>
        )}
        <div>
          <div className="text-xs text-muted-foreground">Main source of funds</div>
          <div className="flex flex-wrap items-center gap-x-2">
            <span>{project.source_of_funds_name ?? "Not specified"}</span>
            {canCreate && !["capitalised", "written_off", "cancelled", "rejected"].includes(project.state) && (
              <button type="button" className="text-xs text-primary hover:underline" onClick={() => { setNewSource(""); setOpenSource(true); }}>Change</button>
            )}
          </div>
        </div>
        {project.contractor_name && (
          <div>
            <div className="text-xs text-muted-foreground">Contractor</div>
            <div>{project.contractor_name}</div>
          </div>
        )}
        {project.contract_ref && (
          <div>
            <div className="text-xs text-muted-foreground">Contract ref</div>
            <div className="font-mono text-xs">{project.contract_ref}</div>
          </div>
        )}
        <div>
          <div className="text-xs text-muted-foreground">Contract amount (KES)</div>
          <div className="font-semibold">
            {Number(project.contract_amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">WIP balance (KES)</div>
          <div className="font-semibold text-amber-700">
            {Number(project.wip_balance).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Physical progress</div>
          <div className="font-semibold">{Number(project.physical_progress_pct).toFixed(1)}%</div>
        </div>
        {project.start_date && (
          <div>
            <div className="text-xs text-muted-foreground">Start date</div>
            <div>
              {new Date(project.start_date).toLocaleDateString("en-KE", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            </div>
          </div>
        )}
        {project.expected_completion_date && (
          <div>
            <div className="text-xs text-muted-foreground">Expected completion</div>
            <div>
              {new Date(project.expected_completion_date).toLocaleDateString("en-KE", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            </div>
          </div>
        )}
        {project.description && (
          <div className="col-span-2 sm:col-span-4">
            <div className="text-xs text-muted-foreground">Description</div>
            <div>{project.description}</div>
          </div>
        )}
      </div>

      {/* Funding breakdown */}
      {project.funding?.length > 0 && <FundingBreakdown rows={project.funding} />}

      {/* Progress update section */}
      {isActive && canCreate && (
        <div className="mb-6 rounded-lg border bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold">Update physical progress</h2>
          <div className="flex items-end gap-3">
            <Field label="Physical progress (%)" htmlFor="prog-pct" className="w-40">
              <Input
                id="prog-pct"
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={progressPct}
                onChange={(e) => setProgressPct(e.target.value)}
                placeholder={`Current: ${Number(project.physical_progress_pct).toFixed(1)}%`}
              />
            </Field>
            <Field label="Notes" htmlFor="prog-notes" className="flex-1">
              <Input
                id="prog-notes"
                value={progressNotes}
                onChange={(e) => setProgressNotes(e.target.value)}
                placeholder="Site visit notes, photos reference…"
              />
            </Field>
            <Button
              onClick={() => saveProgress.mutate()}
              disabled={!progressPct || saveProgress.isPending}
            >
              {saveProgress.isPending ? "Saving…" : "Save progress"}
            </Button>
          </div>
        </div>
      )}

      {/* Cost lines */}
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          Cost postings
        </h2>
        {isActive && canCreate && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setCostForm({ certificateNo: "", costDate: "", amount: "", description: "", sourceOfFundsId: "", notes: "" });
              setCostFiles([]);
              setOpenCost(true);
            }}
          >
            <Plus className="size-4" /> Add cost
          </Button>
        )}
      </div>

      <ResponsiveTable
        rows={project.costs}
        rowKey={(r) => r.id}
        columns={[
          {
            key: "doc_no",
            label: "WCO no.",
            render: (r) => (
              <span className="font-mono text-sm">
                {r.doc_no ?? <span className="text-muted-foreground italic">Draft</span>}
              </span>
            ),
          },
          {
            key: "cost_date",
            label: "Date",
            render: (r) =>
              new Date(r.cost_date).toLocaleDateString("en-KE", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              }),
          },
          {
            key: "certificate_no",
            label: "Certificate no.",
            render: (r) => r.certificate_no ?? "—",
          },
          { key: "description", label: "Description" },
          {
            key: "source_of_funds_name",
            label: "Source of funds",
            render: (r) =>
              r.source_of_funds_name ?? (
                <span className="text-muted-foreground">{project.source_of_funds_name ?? "Not specified"}</span>
              ),
          },
          {
            key: "amount",
            label: "Amount (KES)",
            align: "right",
            render: (r) =>
              Number(r.amount).toLocaleString(undefined, { minimumFractionDigits: 2 }),
          },
          {
            key: "state",
            label: "State",
            render: (r) => (
              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium capitalize text-muted-foreground">
                {r.state.replace(/_/g, " ")}
              </span>
            ),
          },
        ]}
        actions={(r) => (
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setDocsFor(r)} aria-label={`Documents for ${r.doc_no ?? "draft cost"}`}>
              <Paperclip className="size-3" /> Documents
            </Button>
            {isActive && canCreate && r.state === "draft" && (
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  try {
                    await api.post(
                      `/workflow/documents/WCO/${r.id}/submit`,
                      {},
                      { idempotent: true },
                    );
                    toast.success("Cost submitted for approval");
                    qc.invalidateQueries({ queryKey: ["project", id] });
                  } catch (e) {
                    toast.error(errorMessage(e as Error));
                  }
                }}
              >
                <Send className="size-3" /> Submit
              </Button>
            )}
          </div>
        )}
        empty={
          isActive
            ? "No cost postings yet. Click 'Add cost' to record a contractor certificate."
            : "No cost postings. The project must be approved or active before adding costs."
        }
      />

      {/* Dialogs */}
      <ConfirmDialog
        open={dialog === "submit"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Submit project for approval"
        description="This will send the project to Departmental Accounting Officer for approval. Once approved, the project will be active and can accept cost postings."
        confirmLabel="Submit"
        onConfirm={() => {
          submit.mutate();
          setDialog(null);
          return Promise.resolve();
        }}
      />

      <FormDialog open={openSource} onOpenChange={setOpenSource} title="Change the main source of funds"
        description="Cost lines without their own source follow the project's, so the funding breakdown updates. Lines that name a source keep it."
        submitLabel="Save" disabled={!newSource || newSource === project.source_of_funds_id}
        onSubmit={async () => {
          await api.patch(`/projects/${id}/source-of-funds`, { sourceOfFundsId: newSource });
          toast.success("Source of funds changed");
          qc.invalidateQueries({ queryKey: ["project", id] });
        }}>
        <Field label="Main source of funds" htmlFor="proj-new-source" required>
          <CodeValuePicker id="proj-new-source" set="source_of_funds" value={newSource} onChange={setNewSource} placeholder="Choose source…" />
        </Field>
      </FormDialog>

      {/* Add cost dialog */}
      <FormDialog
        open={openCost}
        onOpenChange={setOpenCost}
        title="Add cost posting"
        description="Record a contractor certificate, payment certificate or other cost against this project."
        submitLabel="Add cost"
        disabled={!costFormOk}
        onSubmit={async () => {
          const cost = await api.post<{ id: string }>(`/projects/${id}/costs`, {
            certificateNo: costForm.certificateNo || null,
            costDate: costForm.costDate || undefined,
            amount: Number(costForm.amount),
            description: costForm.description,
            sourceOfFundsId: costForm.sourceOfFundsId || null,
            notes: costForm.notes || null,
          });
          await attachAfterCreate("projects.wip_cost", cost.id, costFiles, "Cost added. Submit it for Departmental Accounting Officer / Finance approval.");
          setCostFiles([]);
          qc.invalidateQueries({ queryKey: ["project", id] });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Certificate / invoice no." htmlFor="cost-cert">
            <Input
              id="cost-cert"
              value={costForm.certificateNo}
              onChange={(e) => setCostForm({ ...costForm, certificateNo: e.target.value })}
              placeholder="e.g. IPC-003"
            />
          </Field>

          <Field label="Cost date" htmlFor="cost-date">
            <Input
              id="cost-date"
              type="date"
              value={costForm.costDate}
              onChange={(e) => setCostForm({ ...costForm, costDate: e.target.value })}
            />
          </Field>

          <Field label="Amount (KES)" htmlFor="cost-amount" required>
            <Input
              id="cost-amount"
              type="number"
              min="0.01"
              step="0.01"
              value={costForm.amount}
              onChange={(e) => setCostForm({ ...costForm, amount: e.target.value })}
              placeholder="e.g. 1250000.00"
            />
          </Field>

          <Field
            label="Source of funds"
            htmlFor="cost-source"
            hint={`Leave as is to use the project's source (${project.source_of_funds_name ?? "not specified"}).`}
          >
            <SimpleSelect
              id="cost-source"
              value={costForm.sourceOfFundsId}
              onChange={(v) => setCostForm({ ...costForm, sourceOfFundsId: v })}
              options={[
                { value: "", label: "Same as project" },
                ...(sources.data?.map((c) => ({ value: c.id, label: c.name })) ?? []),
              ]}
            />
          </Field>

          <Field label="Description" htmlFor="cost-desc" required className="sm:col-span-2">
            <Input
              id="cost-desc"
              value={costForm.description}
              onChange={(e) => setCostForm({ ...costForm, description: e.target.value })}
              placeholder="e.g. Interim Payment Certificate No. 3 — earthworks"
            />
          </Field>

          <Field label="Notes" htmlFor="cost-notes" className="sm:col-span-2">
            <Input
              id="cost-notes"
              value={costForm.notes}
              onChange={(e) => setCostForm({ ...costForm, notes: e.target.value })}
              placeholder="Optional remarks"
            />
          </Field>
        </div>

        <AttachmentPicker files={costFiles} onChange={setCostFiles} hint="Optional. The certificate or invoice, measurement sheets, site photos." camera />

        <div className="flex items-start gap-2 rounded-md bg-blue-50 px-3 py-2 text-xs text-blue-700">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          After adding, submit the cost for Departmental Accounting Officer and Finance approval. The WIP balance updates when the cost is posted.
        </div>
      </FormDialog>
      <RecordDialog open={!!docsFor} onOpenChange={(o) => !o && setDocsFor(null)}
        title={docsFor?.doc_no ? `Cost ${docsFor.doc_no}` : "Draft cost"} description={docsFor?.description}
        fields={docsFor ? [
          { label: "Certificate no.", value: docsFor.certificate_no ?? "—" },
          { label: "Amount (KES)", value: Number(docsFor.amount).toLocaleString(undefined, { minimumFractionDigits: 2 }) },
          { label: "State", value: docsFor.state.replace(/_/g, " ") },
        ] : []}>
        {docsFor && (
          <RecordAttachments ownerType="projects.wip_cost" ownerId={docsFor.id} attach={["projects.wip.create"]}
            editable={["draft", "returned"].includes(docsFor.state)} hint="Certificate or invoice, measurement sheets, site photos." />
        )}
      </RecordDialog>
      <RecordAttachments ownerType="projects.wip_project" ownerId={id} attach={["projects.wip.create"]} hint="Contract, interim certificates, completion certificate, site photos." className="mt-6 rounded-xl border bg-card p-5" />
    </>
  );
}

/** Posted and pending cost per source of funds, with each source's share of the total. */
function FundingBreakdown({ rows }: { rows: FundingRow[] }) {
  const total = rows.reduce((t, r) => t + Number(r.posted) + Number(r.pending), 0);
  return (
    <div className="mb-6 rounded-lg border bg-card p-4">
      <h2 className="mb-3 text-sm font-semibold">Funding by source</h2>
      <ul className="space-y-3">
        {rows.map((r) => {
          const amount = Number(r.posted) + Number(r.pending);
          const share = total > 0 ? (amount / total) * 100 : 0;
          return (
            <li key={r.source_of_funds_id ?? "none"} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate font-medium">{r.source_of_funds_name}</span>
                <span className="shrink-0 tabular-nums">KES {kes(amount)}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
              </div>
              <div className="mt-1 flex justify-between gap-3 text-xs text-muted-foreground">
                <span>{share.toFixed(0)}% of costs</span>
                {Number(r.pending) > 0 && <span className="tabular-nums">KES {kes(r.pending)} awaiting approval</span>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
