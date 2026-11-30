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

interface GuaranteeDetail {
  id: string;
  description: string;
  beneficiary_name: string;
  guarantee_ref?: string;
  amount: string;
  rate_pct: string;
  start_date: string;
  expiry_date: string;
  current_amount: string;
  state: string;
  owner_unit_id?: string;
  owner_unit_name?: string;
  notes?: string;
}

const STATE_BADGE: Record<string, string> = {
  active: "bg-green-100 text-green-800",
  expired: "bg-muted text-muted-foreground",
  called: "bg-red-100 text-red-800",
  cancelled: "bg-muted text-muted-foreground",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function GuaranteeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openAccrue, setOpenAccrue] = useState(false);
  const [openExpire, setOpenExpire] = useState(false);
  const [openCall, setOpenCall] = useState(false);
  const [accrueForm, setAccrueForm] = useState({ amount: "", notes: "" });

  const q = useQuery<GuaranteeDetail>({
    queryKey: ["legal-guarantee", id],
    queryFn: () => api.get(`/legal/guarantees/${id}`),
    staleTime: 15_000,
  });

  const guarantee = q.data;
  const canCreate = can("registers.legal.create");
  const isActive = guarantee?.state === "active";

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!guarantee) return <div className="p-8 text-destructive">Guarantee not found.</div>;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["legal-guarantee", id] });
    qc.invalidateQueries({ queryKey: ["legal-guarantees"] });
  };

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/legal/guarantees" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Guarantees & Indemnities
        </Link>
      </div>

      <PageHeader
        title={guarantee.description}
        description={`Beneficiary: ${guarantee.beneficiary_name}${guarantee.guarantee_ref ? ` · Ref: ${guarantee.guarantee_ref}` : ""}`}
        actions={
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[guarantee.state] ?? "bg-muted text-muted-foreground"}`}>
              {guarantee.state}
            </span>
            {canCreate && isActive && (
              <>
                <Button variant="outline" onClick={() => { setAccrueForm({ amount: "", notes: "" }); setOpenAccrue(true); }}>
                  Accrue interest
                </Button>
                <Button variant="outline" onClick={() => setOpenExpire(true)}>
                  Mark expired
                </Button>
                <Button variant="destructive" onClick={() => setOpenCall(true)}>
                  Mark called
                </Button>
              </>
            )}
          </div>
        }
      />

      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div><div className="text-xs text-muted-foreground">Beneficiary</div><div className="font-medium">{guarantee.beneficiary_name}</div></div>
        <div><div className="text-xs text-muted-foreground">Guarantee ref</div><div>{guarantee.guarantee_ref ?? "—"}</div></div>
        <div><div className="text-xs text-muted-foreground">Start date</div><div>{fmtDate(guarantee.start_date)}</div></div>
        <div><div className="text-xs text-muted-foreground">Expiry date</div><div>{fmtDate(guarantee.expiry_date)}</div></div>
        <div><div className="text-xs text-muted-foreground">Original amount (KES)</div><div className="font-semibold">KES {fmt(guarantee.amount)}</div></div>
        <div><div className="text-xs text-muted-foreground">Current amount (KES)</div><div className="font-semibold">KES {fmt(guarantee.current_amount)}</div></div>
        <div><div className="text-xs text-muted-foreground">Interest rate</div><div>{guarantee.rate_pct}%</div></div>
        {guarantee.owner_unit_name && <div><div className="text-xs text-muted-foreground">Department</div><div>{guarantee.owner_unit_name}</div></div>}
        {guarantee.notes && <div className="col-span-2 sm:col-span-4"><div className="text-xs text-muted-foreground">Notes</div><div>{guarantee.notes}</div></div>}
      </div>

      {/* Accrue interest dialog */}
      <FormDialog
        open={openAccrue}
        onOpenChange={setOpenAccrue}
        title="Accrue Interest"
        description="Add accrued interest to the current amount of this guarantee."
        submitLabel="Accrue"
        disabled={!(Number(accrueForm.amount) > 0)}
        onSubmit={async () => {
          try {
            await api.post(`/legal/guarantees/${id}/accrue`, {
              amount: Number(accrueForm.amount),
              notes: accrueForm.notes || null,
            });
            toast.success("Interest accrued.");
            invalidate();
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      >
        <Field label="Amount (KES)" htmlFor="accrue-amount" required>
          <Input id="accrue-amount" type="number" min="0.01" step="0.01" value={accrueForm.amount} onChange={(e) => setAccrueForm({ ...accrueForm, amount: e.target.value })} placeholder="0.00" />
        </Field>
        <Field label="Notes" htmlFor="accrue-notes">
          <Input id="accrue-notes" value={accrueForm.notes} onChange={(e) => setAccrueForm({ ...accrueForm, notes: e.target.value })} placeholder="Optional" />
        </Field>
      </FormDialog>

      {/* Expire confirmation dialog */}
      <FormDialog
        open={openExpire}
        onOpenChange={setOpenExpire}
        title="Mark Guarantee as Expired"
        description="This will mark the guarantee as expired. This action cannot be undone."
        submitLabel="Mark Expired"
        disabled={false}
        onSubmit={async () => {
          try {
            await api.post(`/legal/guarantees/${id}/expire`, {});
            toast.success("Guarantee marked as expired.");
            invalidate();
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      >
        <p className="text-sm text-muted-foreground">
          Are you sure you want to mark <strong>{guarantee.description}</strong> as expired?
        </p>
      </FormDialog>

      {/* Call confirmation dialog */}
      <FormDialog
        open={openCall}
        onOpenChange={setOpenCall}
        title="Mark Guarantee as Called"
        description="This will mark the guarantee as called (i.e. the beneficiary has invoked it)."
        submitLabel="Mark Called"
        disabled={false}
        onSubmit={async () => {
          try {
            await api.post(`/legal/guarantees/${id}/call`, {});
            toast.success("Guarantee marked as called.");
            invalidate();
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      >
        <p className="text-sm text-muted-foreground">
          Are you sure you want to mark <strong>{guarantee.description}</strong> as called?
        </p>
      </FormDialog>
      <RecordAttachments ownerType="legal.guarantee" ownerId={id} attach={["registers.legal.create"]} hint="The guarantee or bond, correspondence." className="mt-6 rounded-xl border bg-card p-5" />
    </>
  );
}
