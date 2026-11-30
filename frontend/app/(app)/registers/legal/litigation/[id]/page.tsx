"use client";

import { use, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/patterns/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormDialog } from "@/components/patterns/form-dialog";
import { Field } from "@/components/patterns/field";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";
import { RecordAttachments } from "@/components/patterns/attachments";

interface LitigationHearing {
  id: string;
  hearing_date: string;
  outcome?: string;
  notes?: string;
}

interface LitigationCost {
  id: string;
  cost_date: string;
  amount: string;
  description: string;
  notes?: string;
}

interface LitigationDetail {
  id: string;
  case_ref: string;
  description: string;
  plaintiff: string;
  defendant: string;
  claim_amount: string;
  next_hearing_date?: string;
  status: string;
  legal_costs_to_date: string;
  owner_unit_name?: string;
  notes?: string;
  hearings: LitigationHearing[];
  costs: LitigationCost[];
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

export default function LitigationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openHearing, setOpenHearing] = useState(false);
  const [openCost, setOpenCost] = useState(false);
  const [openClose, setOpenClose] = useState(false);
  const [hForm, setHForm] = useState({ hearingDate: "", outcome: "", notes: "" });
  const [cForm, setCForm] = useState({ costDate: "", amount: "", description: "", notes: "" });
  const [closeForm, setCloseForm] = useState({ status: "settled", notes: "" });

  const q = useQuery<LitigationDetail>({
    queryKey: ["legal-litigation", id],
    queryFn: () => api.get(`/legal/litigations/${id}`),
    staleTime: 15_000,
  });

  const lit = q.data;
  const canCreate = can("registers.legal.create");
  const isActive = lit?.status === "active";

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!lit) return <div className="p-8 text-destructive">Litigation case not found.</div>;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["legal-litigation", id] });
    qc.invalidateQueries({ queryKey: ["legal-litigations"] });
  };

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/legal/litigation" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Litigation Register
        </Link>
      </div>

      <PageHeader
        title={lit.case_ref}
        description={lit.description}
        actions={
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_BADGE[lit.status] ?? "bg-muted text-muted-foreground"}`}>
              {lit.status}
            </span>
            {canCreate && (
              <>
                <Button variant="outline" onClick={() => { setHForm({ hearingDate: "", outcome: "", notes: "" }); setOpenHearing(true); }}>
                  Add hearing
                </Button>
                <Button variant="outline" onClick={() => { setCForm({ costDate: "", amount: "", description: "", notes: "" }); setOpenCost(true); }}>
                  Record cost
                </Button>
                {isActive && (
                  <Button variant="destructive" onClick={() => { setCloseForm({ status: "settled", notes: "" }); setOpenClose(true); }}>
                    Close case
                  </Button>
                )}
              </>
            )}
          </div>
        }
      />

      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div><div className="text-xs text-muted-foreground">Case ref</div><div className="font-medium">{lit.case_ref}</div></div>
        <div><div className="text-xs text-muted-foreground">Plaintiff</div><div>{lit.plaintiff}</div></div>
        <div><div className="text-xs text-muted-foreground">Defendant</div><div>{lit.defendant}</div></div>
        <div><div className="text-xs text-muted-foreground">Next hearing</div><div>{fmtDate(lit.next_hearing_date)}</div></div>
        <div><div className="text-xs text-muted-foreground">Claim amount (KES)</div><div className="font-semibold">KES {fmt(lit.claim_amount)}</div></div>
        <div><div className="text-xs text-muted-foreground">Legal costs to date (KES)</div><div className="font-semibold">KES {fmt(lit.legal_costs_to_date)}</div></div>
        {lit.owner_unit_name && <div><div className="text-xs text-muted-foreground">Department</div><div>{lit.owner_unit_name}</div></div>}
        {lit.notes && <div className="col-span-2 sm:col-span-4"><div className="text-xs text-muted-foreground">Notes</div><div>{lit.notes}</div></div>}
      </div>

      <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wide">Hearings</h2>
      <ResponsiveTable
        rows={lit.hearings}
        rowKey={(r) => r.id}
        columns={[
          { key: "hearing_date", label: "Hearing date", render: (r) => fmtDate(r.hearing_date) },
          { key: "outcome", label: "Outcome", render: (r) => r.outcome ?? "—" },
          { key: "notes", label: "Notes", render: (r) => r.notes ?? "—" },
        ]}
        empty="No hearings recorded yet."
      />

      <h2 className="mb-3 mt-6 text-sm font-semibold text-muted-foreground uppercase tracking-wide">Costs</h2>
      <ResponsiveTable
        rows={lit.costs}
        rowKey={(r) => r.id}
        columns={[
          { key: "cost_date", label: "Date", render: (r) => fmtDate(r.cost_date) },
          { key: "description", label: "Description" },
          { key: "amount", label: "Amount (KES)", align: "right", render: (r) => fmt(r.amount) },
          { key: "notes", label: "Notes", render: (r) => r.notes ?? "—" },
        ]}
        empty="No costs recorded yet."
      />

      {/* Add hearing dialog */}
      <FormDialog
        open={openHearing}
        onOpenChange={setOpenHearing}
        title="Add Hearing"
        description="Record a hearing date and outcome."
        submitLabel="Save Hearing"
        disabled={!hForm.hearingDate}
        onSubmit={async () => {
          try {
            await api.post(`/legal/litigations/${id}/hearings`, {
              hearingDate: hForm.hearingDate,
              outcome: hForm.outcome || null,
              notes: hForm.notes || null,
            });
            toast.success("Hearing added.");
            invalidate();
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Hearing date" htmlFor="h-date" required>
            <Input id="h-date" type="date" value={hForm.hearingDate} onChange={(e) => setHForm({ ...hForm, hearingDate: e.target.value })} />
          </Field>
          <Field label="Outcome" htmlFor="h-outcome">
            <Input id="h-outcome" value={hForm.outcome} onChange={(e) => setHForm({ ...hForm, outcome: e.target.value })} placeholder="e.g. Adjourned to 15 Jan 2027" />
          </Field>
        </div>
        <Field label="Notes" htmlFor="h-notes">
          <Input id="h-notes" value={hForm.notes} onChange={(e) => setHForm({ ...hForm, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>

      {/* Record cost dialog */}
      <FormDialog
        open={openCost}
        onOpenChange={setOpenCost}
        title="Record Legal Cost"
        description="Record a cost incurred in this litigation."
        submitLabel="Save Cost"
        disabled={!(Number(cForm.amount) > 0) || !cForm.description.trim()}
        onSubmit={async () => {
          try {
            await api.post(`/legal/litigations/${id}/costs`, {
              costDate: cForm.costDate || undefined,
              amount: Number(cForm.amount),
              description: cForm.description,
              notes: cForm.notes || null,
            });
            toast.success("Cost recorded.");
            invalidate();
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Cost date" htmlFor="c-date">
            <Input id="c-date" type="date" value={cForm.costDate} onChange={(e) => setCForm({ ...cForm, costDate: e.target.value })} />
          </Field>
          <Field label="Amount (KES)" htmlFor="c-amount" required>
            <Input id="c-amount" type="number" min="0.01" step="0.01" value={cForm.amount} onChange={(e) => setCForm({ ...cForm, amount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Description" htmlFor="c-desc" required>
            <Input id="c-desc" value={cForm.description} onChange={(e) => setCForm({ ...cForm, description: e.target.value })} placeholder="e.g. Advocate fees — January 2027" />
          </Field>
        </div>
        <Field label="Notes" htmlFor="c-notes">
          <Input id="c-notes" value={cForm.notes} onChange={(e) => setCForm({ ...cForm, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>

      {/* Close case dialog */}
      <FormDialog
        open={openClose}
        onOpenChange={setOpenClose}
        title="Close Litigation Case"
        description="Mark this case as resolved. This action cannot be undone."
        submitLabel="Close Case"
        disabled={false}
        onSubmit={async () => {
          try {
            await api.post(`/legal/litigations/${id}/close`, {
              status: closeForm.status,
              notes: closeForm.notes || null,
            });
            toast.success("Case closed.");
            invalidate();
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      >
        <Field label="Outcome" htmlFor="close-status" required>
          <select
            id="close-status"
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            value={closeForm.status}
            onChange={(e) => setCloseForm({ ...closeForm, status: e.target.value })}
          >
            <option value="settled">Settled</option>
            <option value="dismissed">Dismissed</option>
            <option value="won">Won</option>
            <option value="lost">Lost</option>
            <option value="withdrawn">Withdrawn</option>
          </select>
        </Field>
        <Field label="Notes" htmlFor="close-notes">
          <Input id="close-notes" value={closeForm.notes} onChange={(e) => setCloseForm({ ...closeForm, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
      <RecordAttachments ownerType="legal.litigation" ownerId={id} attach={["registers.legal.create"]} hint="Pleadings, rulings, advocates’ correspondence." className="mt-6 rounded-xl border bg-card p-5" />
    </>
  );
}
