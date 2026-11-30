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

interface ImprestDetail {
  id: string;
  staff_name: string;
  staff_no?: string;
  amount: string;
  purpose: string;
  issued_on: string;
  due_by: string;
  surrendered_amount: string;
  cash_returned: string;
  state: string;
  owner_unit_name?: string;
  notes?: string;
  is_overdue: boolean;
}

const STATE_BADGE: Record<string, string> = {
  outstanding: "bg-blue-100 text-blue-800",
  partial: "bg-amber-100 text-amber-800",
  surrendered: "bg-green-100 text-green-800",
  overdue: "bg-red-100 text-red-800",
  cancelled: "bg-muted text-muted-foreground",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" });

export default function ImprestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openSurrender, setOpenSurrender] = useState(false);
  const [sForm, setSForm] = useState({ surrenderedAmount: "", cashReturned: "", notes: "" });

  const q = useQuery<ImprestDetail>({
    queryKey: ["finance-imprest", id],
    queryFn: () => api.get(`/finance/imprest/${id}`),
    staleTime: 15_000,
  });

  const imprest = q.data;
  const canCreate = can("registers.financial.create");
  const canSurrender = imprest && !["surrendered", "cancelled"].includes(imprest.state) && canCreate;
  const balance = imprest ? Number(imprest.amount) - Number(imprest.surrendered_amount) - Number(imprest.cash_returned) : 0;

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!imprest) return <div className="p-8 text-destructive">Imprest not found.</div>;

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/finance/imprest" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Imprest Register
        </Link>
      </div>

      <PageHeader
        title={`Imprest — ${imprest.staff_name}`}
        description={`KES ${fmt(imprest.amount)} · ${imprest.purpose}`}
        actions={
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[imprest.state] ?? "bg-muted text-muted-foreground"}`}>
              {imprest.state.replace("_", " ")}
            </span>
            {canSurrender && (
              <Button onClick={() => { setSForm({ surrenderedAmount: "", cashReturned: "", notes: "" }); setOpenSurrender(true); }}>
                Record Surrender
              </Button>
            )}
          </div>
        }
      />

      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div><div className="text-xs text-muted-foreground">Staff name</div><div className="font-medium">{imprest.staff_name}</div></div>
        <div><div className="text-xs text-muted-foreground">Staff no.</div><div>{imprest.staff_no ?? "—"}</div></div>
        <div><div className="text-xs text-muted-foreground">Amount issued</div><div className="font-semibold">KES {fmt(imprest.amount)}</div></div>
        <div><div className="text-xs text-muted-foreground">Balance</div><div className={`font-semibold ${balance > 0 ? "text-amber-700" : "text-green-700"}`}>KES {fmt(balance)}</div></div>
        <div><div className="text-xs text-muted-foreground">Issued on</div><div>{fmtDate(imprest.issued_on)}</div></div>
        <div><div className="text-xs text-muted-foreground">Due by</div><div className={imprest.is_overdue ? "text-red-600 font-medium" : ""}>{fmtDate(imprest.due_by)}{imprest.is_overdue ? " (overdue)" : ""}</div></div>
        <div><div className="text-xs text-muted-foreground">Surrendered</div><div>KES {fmt(imprest.surrendered_amount)}</div></div>
        <div><div className="text-xs text-muted-foreground">Cash returned</div><div>KES {fmt(imprest.cash_returned)}</div></div>
        {imprest.owner_unit_name && <div><div className="text-xs text-muted-foreground">Department</div><div>{imprest.owner_unit_name}</div></div>}
        {imprest.notes && <div className="col-span-2 sm:col-span-4"><div className="text-xs text-muted-foreground">Notes</div><div>{imprest.notes}</div></div>}
        <div className="col-span-2 sm:col-span-4">
          <div className="text-xs text-muted-foreground">Purpose</div><div>{imprest.purpose}</div>
        </div>
      </div>

      <FormDialog
        open={openSurrender}
        onOpenChange={setOpenSurrender}
        title="Record Surrender"
        description="Enter the amount surrendered (supported by receipts) and any cash returned."
        submitLabel="Save Surrender"
        disabled={!sForm.surrenderedAmount && !sForm.cashReturned}
        onSubmit={async () => {
          try {
            await api.post(`/finance/imprest/${id}/surrender`, {
              surrenderedAmount: Number(sForm.surrenderedAmount) || 0,
              cashReturned: Number(sForm.cashReturned) || 0,
              notes: sForm.notes || null,
            });
            toast.success("Surrender recorded.");
            qc.invalidateQueries({ queryKey: ["finance-imprest", id] });
            qc.invalidateQueries({ queryKey: ["finance-imprests"] });
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount surrendered (KES)" htmlFor="sur-amount">
            <Input id="sur-amount" type="number" min="0" step="0.01" value={sForm.surrenderedAmount} onChange={(e) => setSForm({ ...sForm, surrenderedAmount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Cash returned (KES)" htmlFor="sur-cash">
            <Input id="sur-cash" type="number" min="0" step="0.01" value={sForm.cashReturned} onChange={(e) => setSForm({ ...sForm, cashReturned: e.target.value })} placeholder="0.00" />
          </Field>
        </div>
        <Field label="Notes" htmlFor="sur-notes">
          <Input id="sur-notes" value={sForm.notes} onChange={(e) => setSForm({ ...sForm, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>
      <RecordAttachments ownerType="finance.imprest" ownerId={id} attach={["registers.financial.create"]} hint="Imprest warrant, receipts for the surrender." className="mt-6 rounded-xl border bg-card p-5" />
    </>
  );
}
