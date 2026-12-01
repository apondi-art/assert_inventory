"use client";

import { use, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/patterns/page-header";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/patterns/form-dialog";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";
import { SerialChips } from "@/components/inventory/serials";
import { RecordAttachments } from "@/components/patterns/attachments";

interface StockLossDetail {
  id: string;
  store_id: string;
  variant_id: string;
  loss_date: string;
  loss_type: string;
  quantity: string;
  unit_cost: string;
  loss_value: string;
  state: string;
  police_ref?: string;
  owner_unit_id?: string;
  notes?: string;
  serial_nos?: string[];
  store_name?: string;
  item_name?: string;
  variant_name?: string;
  owner_unit_name?: string;
  unit_of_measure?: string;
}

const STATE_BADGE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-green-100 text-green-800",
  rejected: "bg-muted text-muted-foreground",
};

const LOSS_TYPE_LABEL: Record<string, string> = {
  damage: "Damage",
  expiry: "Expiry",
  theft: "Theft",
  shortage: "Shortage",
  other: "Other",
};

const fmt = (v: string | number) =>
  Number(v).toLocaleString("en-KE", { minimumFractionDigits: 2 });

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function StockLossDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();
  const [openApprove, setOpenApprove] = useState(false);
  const [openReject, setOpenReject] = useState(false);

  const q = useQuery<StockLossDetail>({
    queryKey: ["legal-stock-loss", id],
    queryFn: () => api.get(`/legal/stock-losses/${id}`),
    staleTime: 15_000,
  });

  const loss = q.data;
  const canApprove = can("registers.legal.approve");
  const isPending = loss?.state === "pending";

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!loss) return <div className="p-8 text-destructive">Stock loss not found.</div>;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["legal-stock-loss", id] });
    qc.invalidateQueries({ queryKey: ["legal-stock-losses"] });
  };

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/legal/stock-losses" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Stock Losses Register
        </Link>
      </div>

      <PageHeader
        title={`${loss.item_name ?? "Stock loss"} — ${loss.variant_name ?? ""}`}
        description={`${loss.store_name ?? "Unknown store"} · ${LOSS_TYPE_LABEL[loss.loss_type] ?? loss.loss_type} · ${fmtDate(loss.loss_date)}`}
        actions={
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATE_BADGE[loss.state] ?? "bg-muted text-muted-foreground"}`}>
              {loss.state}
            </span>
            {canApprove && isPending && (
              <>
                <Button onClick={() => setOpenApprove(true)}>
                  Approve
                </Button>
                <Button variant="outline" onClick={() => setOpenReject(true)}>
                  Reject
                </Button>
              </>
            )}
          </div>
        }
      />

      {isPending && canApprove && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            Approving will reduce stock balance by <strong>{Number(loss.quantity).toLocaleString("en-KE")} {loss.unit_of_measure ?? "units"}</strong> and
            write off <strong>KES {fmt(loss.loss_value)}</strong> from the {loss.store_name ?? "store"}.
          </span>
        </div>
      )}

      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-4">
        <div><div className="text-xs text-muted-foreground">Store</div><div className="font-medium">{loss.store_name ?? "—"}</div></div>
        <div><div className="text-xs text-muted-foreground">Item</div><div>{loss.item_name ?? "—"}</div></div>
        <div><div className="text-xs text-muted-foreground">Variant</div><div>{loss.variant_name ?? "—"}</div></div>
        <div><div className="text-xs text-muted-foreground">Loss date</div><div>{fmtDate(loss.loss_date)}</div></div>
        <div><div className="text-xs text-muted-foreground">Loss type</div><div className="capitalize">{LOSS_TYPE_LABEL[loss.loss_type] ?? loss.loss_type}</div></div>
        <div><div className="text-xs text-muted-foreground">Quantity</div><div>{Number(loss.quantity).toLocaleString("en-KE")} {loss.unit_of_measure ?? ""}</div></div>
        <div><div className="text-xs text-muted-foreground">Unit cost (KES)</div><div>KES {fmt(loss.unit_cost)}</div></div>
        <div><div className="text-xs text-muted-foreground">Loss value (KES)</div><div className="font-semibold">KES {fmt(loss.loss_value)}</div></div>
        {loss.police_ref && <div><div className="text-xs text-muted-foreground">Police ref</div><div>{loss.police_ref}</div></div>}
        {loss.owner_unit_name && <div><div className="text-xs text-muted-foreground">Department</div><div>{loss.owner_unit_name}</div></div>}
        {loss.notes && <div className="col-span-2 sm:col-span-4"><div className="text-xs text-muted-foreground">Notes</div><div>{loss.notes}</div></div>}
        {(loss.serial_nos?.length ?? 0) > 0 && <div className="col-span-2 sm:col-span-4"><div className="text-xs text-muted-foreground">Serial numbers written off</div><SerialChips serials={loss.serial_nos} /></div>}
      </div>

      {/* Approve confirmation dialog */}
      <FormDialog
        open={openApprove}
        onOpenChange={setOpenApprove}
        title="Approve Stock Write-off"
        description="This will deduct the quantity from the stock balance and write off the loss value."
        submitLabel="Approve Write-off"
        disabled={false}
        onSubmit={async () => {
          try {
            await api.post(`/legal/stock-losses/${id}/approve`, {});
            toast.success("Stock loss approved and stock balance updated.");
            invalidate();
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      >
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          <p>This will permanently reduce the stock balance by <strong>{Number(loss.quantity).toLocaleString("en-KE")} {loss.unit_of_measure ?? "units"}</strong> ({loss.variant_name}) in {loss.store_name}.</p>
          <p className="mt-1">Total write-off value: <strong>KES {fmt(loss.loss_value)}</strong></p>
        </div>
      </FormDialog>

      {/* Reject confirmation dialog */}
      <FormDialog
        open={openReject}
        onOpenChange={setOpenReject}
        title="Reject Stock Loss"
        description="Reject this stock loss write-off request."
        submitLabel="Reject"
        disabled={false}
        onSubmit={async () => {
          try {
            await api.post(`/legal/stock-losses/${id}/reject`, {});
            toast.success("Stock loss rejected.");
            invalidate();
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      >
        <p className="text-sm text-muted-foreground">
          Are you sure you want to reject this stock loss? The stock balance will not be affected.
        </p>
      </FormDialog>
      <RecordAttachments ownerType="legal.stock_loss" ownerId={id} attach={["registers.legal.create"]} hint="Board of survey report, police abstract, photos." className="mt-6 rounded-xl border bg-card p-5" />
    </>
  );
}
