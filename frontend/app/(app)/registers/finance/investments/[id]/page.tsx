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
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";
import { RecordAttachments } from "@/components/patterns/attachments";

interface InvestmentDetail {
  id: string;
  investment_type: string;
  institution: string;
  amount: string;
  rate_pct: string;
  start_date: string;
  maturity_date: string;
  expected_interest?: string;
  actual_interest?: string;
  state: string;
  owner_unit_name?: string;
  notes?: string;
}

const STATE_BADGE: Record<string, string> = {
  active: "bg-green-100 text-green-800",
  matured: "bg-blue-100 text-blue-800",
  rolled_over: "bg-amber-100 text-amber-800",
  withdrawn: "bg-muted text-muted-foreground",
};

const TYPE_LABELS: Record<string, string> = {
  fixed_deposit: "Fixed Deposit", t_bill: "T-Bill", bond: "Bond", money_market: "Money Market", other: "Other",
};

const fmt = (v: string | number | undefined | null) =>
  v != null ? Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 }) : "—";

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function InvestmentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openMature, setOpenMature] = useState(false);
  const [mForm, setMForm] = useState({ actualInterest: "", notes: "" });

  const q = useQuery<InvestmentDetail>({
    queryKey: ["finance-investment", id],
    queryFn: () => api.get(`/finance/investments/${id}`),
    staleTime: 15_000,
  });

  const investment = q.data;
  const canCreate = can("registers.financial.create");

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!investment) return <div className="p-8 text-destructive">Investment not found.</div>;

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/finance/investments" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Investments
        </Link>
      </div>

      <PageHeader
        title={`${TYPE_LABELS[investment.investment_type] ?? investment.investment_type} — ${investment.institution}`}
        description={`KES ${fmt(investment.amount)} at ${Number(investment.rate_pct).toFixed(2)}% · Matures ${fmtDate(investment.maturity_date)}`}
        actions={
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[investment.state] ?? "bg-muted text-muted-foreground"}`}>
              {investment.state.replace("_", " ")}
            </span>
            {investment.state === "active" && canCreate && (
              <Button onClick={() => { setMForm({ actualInterest: "", notes: "" }); setOpenMature(true); }}>
                Record Maturity
              </Button>
            )}
          </div>
        }
      />

      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div><div className="text-xs text-muted-foreground">Type</div><div>{TYPE_LABELS[investment.investment_type] ?? investment.investment_type}</div></div>
        <div><div className="text-xs text-muted-foreground">Institution</div><div className="font-medium">{investment.institution}</div></div>
        <div><div className="text-xs text-muted-foreground">Principal</div><div className="font-semibold">KES {fmt(investment.amount)}</div></div>
        <div><div className="text-xs text-muted-foreground">Rate</div><div>{Number(investment.rate_pct).toFixed(2)}%</div></div>
        <div><div className="text-xs text-muted-foreground">Start date</div><div>{fmtDate(investment.start_date)}</div></div>
        <div><div className="text-xs text-muted-foreground">Maturity date</div><div>{fmtDate(investment.maturity_date)}</div></div>
        <div><div className="text-xs text-muted-foreground">Expected interest</div><div>KES {fmt(investment.expected_interest)}</div></div>
        <div><div className="text-xs text-muted-foreground">Actual interest</div><div>KES {fmt(investment.actual_interest)}</div></div>
        {investment.owner_unit_name && <div><div className="text-xs text-muted-foreground">Department</div><div>{investment.owner_unit_name}</div></div>}
        {investment.notes && <div className="col-span-2 sm:col-span-4"><div className="text-xs text-muted-foreground">Notes</div><div>{investment.notes}</div></div>}
      </div>

      <FormDialog open={openMature} onOpenChange={setOpenMature} title="Record Investment Maturity"
        description="Enter the actual interest received at maturity." submitLabel="Record Maturity"
        disabled={mForm.actualInterest === ""}
        onSubmit={async () => {
          try {
            await api.post(`/finance/investments/${id}/mature`, {
              actualInterest: Number(mForm.actualInterest),
              notes: mForm.notes || null,
            });
            toast.success("Investment marked as matured.");
            qc.invalidateQueries({ queryKey: ["finance-investment", id] });
            qc.invalidateQueries({ queryKey: ["finance-investments"] });
          } catch (e) { toast.error(errorMessage(e)); throw e; }
        }}>
        <Field label="Actual interest received (KES)" htmlFor="mat-interest" required>
          <Input id="mat-interest" type="number" min="0" step="0.01" value={mForm.actualInterest} onChange={(e) => setMForm({ ...mForm, actualInterest: e.target.value })} placeholder="0.00" />
        </Field>
        <Field label="Notes" htmlFor="mat-notes">
          <Input id="mat-notes" value={mForm.notes} onChange={(e) => setMForm({ ...mForm, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
      <RecordAttachments ownerType="finance.investment" ownerId={id} attach={["registers.financial.create"]} hint="Certificates, contract notes." className="mt-6 rounded-xl border bg-card p-5" />
    </>
  );
}
