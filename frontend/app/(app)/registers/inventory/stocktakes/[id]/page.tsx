"use client";

import { Fragment, use, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Send, Undo2, CheckCircle2, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";
import { ApprovalStatus } from "@/components/workflow/approval-status";
import { SerialChips, SerialPicker, SerialTextInput, parseSerialText, repeatedSerials } from "@/components/inventory/serials";
import { RecordAttachments } from "@/components/patterns/attachments";

interface StocktakeLine {
  id: string;
  variant_id: string;
  variant_code: string;
  variant_name: string;
  item_name: string;
  unit_of_measure: string;
  system_qty: string;
  counted_qty: string;
  variance: string;
  unit_cost: string;
  notes?: string;
  serial_tracked: boolean;
  /** Units missing (shortfall) or found (surplus). */
  serial_nos: string[];
}

interface StocktakeDetail {
  id: string;
  doc_no?: string;
  store_id: string;
  store_name: string;
  count_date: string;
  notes?: string;
  state: string;
  workflow_instance_id?: string;
  lines: StocktakeLine[];
}

const EDITABLE = ["draft", "returned"];

export default function StocktakeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();

  // local edits before saving: map of lineId → counted qty string
  const [pending, setPending] = useState<Record<string, string>>({});
  const [dialog, setDialog] = useState<null | "submit" | "recall">(null);
  // found serials being typed: map of lineId → text (saved on blur)
  const [foundText, setFoundText] = useState<Record<string, string>>({});
  // missing serials ticked but not yet saved and reloaded: map of lineId → serials.
  // Saves run one at a time per line; ticks made meanwhile wait and the newest list is sent next.
  const [ticked, setTicked] = useState<Record<string, string[]>>({});
  const saving = useRef<Record<string, boolean>>({});
  const queued = useRef<Record<string, string[] | undefined>>({});

  const q = useQuery<StocktakeDetail>({
    queryKey: ["inventory-stocktake", id],
    queryFn: () => api.get(`/inventory/stocktakes/${id}`),
    staleTime: 15_000,
  });

  const submit = useMutation({
    mutationFn: () => api.post(`/workflow/documents/STK/${id}/submit`, {}, { idempotent: true }),
    onSuccess: () => { toast.success("Submitted to Departmental Accounting Officer for variance approval"); qc.invalidateQueries({ queryKey: ["inventory-stocktake", id] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const recall = useMutation({
    mutationFn: () => api.post(`/workflow/documents/STK/${id}/withdraw`, { kind: "recall" }),
    onSuccess: () => { toast.success("Recalled to draft"); qc.invalidateQueries({ queryKey: ["inventory-stocktake", id] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  // A new count clears the line's serials (they meant missing or found units for the old count).
  const saveLine = async (lineId: string, countedQty: string, serialNos?: string[]) => {
    const val = Number(countedQty);
    if (isNaN(val) || val < 0) return;
    try {
      await api.patch(`/inventory/stocktakes/${id}/lines/${lineId}`, { countedQty: val, ...(serialNos && { serialNos }) });
    } catch (e) {
      toast.error(errorMessage(e));
      return;
    }
    setPending((p) => { const n = { ...p }; delete n[lineId]; return n; });
    qc.invalidateQueries({ queryKey: ["inventory-stocktake", id] });
  };

  const clearTicked = (lineId: string) => setTicked((t) => { const n = { ...t }; delete n[lineId]; return n; });

  const tickSerials = async (lineId: string, countedQty: string, serials: string[]) => {
    setTicked((t) => ({ ...t, [lineId]: serials }));
    queued.current[lineId] = serials;
    if (saving.current[lineId]) return;
    saving.current[lineId] = true;
    try {
      let next: string[] | undefined;
      while ((next = queued.current[lineId]) !== undefined) {
        queued.current[lineId] = undefined;
        try {
          await api.patch(`/inventory/stocktakes/${id}/lines/${lineId}`, { countedQty: Number(countedQty), serialNos: next });
        } catch (e) {
          toast.error(errorMessage(e));
          queued.current[lineId] = undefined;
          clearTicked(lineId);
          await qc.invalidateQueries({ queryKey: ["inventory-stocktake", id] });
          return;
        }
      }
      await qc.invalidateQueries({ queryKey: ["inventory-stocktake", id] });
      // Show the saved list once it has loaded, unless more ticks came in meanwhile.
      if (queued.current[lineId] === undefined) clearTicked(lineId);
    } finally {
      saving.current[lineId] = false;
      if (queued.current[lineId] !== undefined) void tickSerials(lineId, countedQty, queued.current[lineId]!);
    }
  };

  const stk = q.data;
  const canCreate = can("inventory.stocktake.create");
  const isEditable = stk && EDITABLE.includes(stk.state);
  const isPending = stk && ["submitted", "in_approval"].includes(stk.state);
  const hasVariances = stk?.lines.some((l) => Number(l.variance) !== 0);
  const variances = stk?.lines.filter((l) => Number(l.variance) !== 0) ?? [];

  if (q.isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!stk) return <div className="p-8 text-destructive">Stock-take not found.</div>;

  return (
    <>
      <div className="mb-4">
        <Link href="/registers/inventory/stocktakes" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Stock-takes
        </Link>
      </div>

      <PageHeader
        title={stk.doc_no ?? "Draft Stock-take"}
        description={`${stk.store_name} · ${new Date(stk.count_date).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" })}`}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={stk.state} />
            {isEditable && canCreate && (
              <Button onClick={() => setDialog("submit")}>
                <Send className="size-4" /> Submit variances
              </Button>
            )}
            {stk && ["submitted", "in_approval"].includes(stk.state) && canCreate && (
              <Button variant="outline" onClick={() => setDialog("recall")}>
                <Undo2 className="size-4" /> Recall
              </Button>
            )}
          </div>
        }
      />

      {/* Banners */}
      {isPending && <ApprovalStatus instanceId={stk.workflow_instance_id} fallback="Waiting for the Departmental Accounting Officer to review the variances." />}
      {stk.state === "posted" && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-green-500/30 bg-green-50 px-4 py-3 text-sm text-green-700">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          Posted — {variances.length} variance(s) applied. Stock balances updated.
        </div>
      )}
      {isEditable && hasVariances && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          {variances.length} variance(s) found. Review them below then submit for Departmental Accounting Officer approval.
        </div>
      )}

      {/* Metadata */}
      <div className="mb-6 mt-4 grid grid-cols-2 gap-4 rounded-lg border bg-card p-4 text-sm sm:grid-cols-3">
        <div><div className="text-xs text-muted-foreground">Store</div><div className="font-medium">{stk.store_name}</div></div>
        <div>
          <div className="text-xs text-muted-foreground">Count date</div>
          <div>{new Date(stk.count_date).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" })}</div>
        </div>
        <div><div className="text-xs text-muted-foreground">Variants</div><div>{stk.lines.length} ({variances.length} with variance)</div></div>
        {stk.notes && <div className="col-span-2 sm:col-span-3"><div className="text-xs text-muted-foreground">Notes</div><div>{stk.notes}</div></div>}
      </div>

      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Count sheet</h2>
      <p className="mb-4 text-xs text-muted-foreground">
        {isEditable
          ? "Enter the physically counted quantity for each item. The system quantity is what the records show. Click out of a field to save."
          : "Read-only view of the count."}
      </p>

      <div className="rounded-lg border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="px-4 py-2 text-left font-medium text-muted-foreground">Item</th>
              <th className="px-4 py-2 text-left font-medium text-muted-foreground">Variant</th>
              <th className="px-4 py-2 text-left font-medium text-muted-foreground">Unit</th>
              <th className="px-4 py-2 text-right font-medium text-muted-foreground">System qty</th>
              <th className="px-4 py-2 text-right font-medium text-muted-foreground">Counted qty</th>
              <th className="px-4 py-2 text-right font-medium text-muted-foreground">Variance</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {stk.lines.map((line) => {
              const variance = Number(pending[line.id] !== undefined ? pending[line.id] : line.counted_qty) - Number(line.system_qty);
              const hasVariance = variance !== 0;
              const savedVariance = Number(line.counted_qty) - Number(line.system_qty);
              const showSerials = line.serial_tracked && savedVariance !== 0 && pending[line.id] === undefined
                && (isEditable || (line.serial_nos?.length ?? 0) > 0);
              return (
                <Fragment key={line.id}>
                <tr className={hasVariance ? "bg-amber-50/50" : ""}>
                  <td className="px-4 py-2">{line.item_name}</td>
                  <td className="px-4 py-2 text-muted-foreground">{line.variant_name}</td>
                  <td className="px-4 py-2 text-muted-foreground">{line.unit_of_measure}</td>
                  <td className="px-4 py-2 text-right font-mono">{Number(line.system_qty).toLocaleString()}</td>
                  <td className="px-4 py-2 text-right">
                    {isEditable ? (
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        className="h-7 w-24 text-right ml-auto"
                        value={pending[line.id] ?? line.counted_qty}
                        onChange={(e) => setPending({ ...pending, [line.id]: e.target.value })}
                        onBlur={(e) => {
                          if (pending[line.id] !== undefined) saveLine(line.id, e.target.value);
                        }}
                      />
                    ) : (
                      <span className="font-mono">{Number(line.counted_qty).toLocaleString()}</span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {hasVariance ? (
                      <span className={variance > 0 ? "text-green-700 font-medium" : "text-red-700 font-medium"}>
                        {variance > 0 ? "+" : ""}{variance.toLocaleString()}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
                {showSerials && (
                  <tr className="bg-amber-50/30">
                    <td colSpan={6} className="px-4 pb-3 pt-1">
                      {!isEditable ? (
                        <div className="text-xs">
                          <span className="mr-2 text-muted-foreground">{savedVariance < 0 ? "Not found:" : "Found:"}</span>
                          <SerialChips serials={line.serial_nos} />
                        </div>
                      ) : savedVariance < 0 ? (
                        <div className="max-w-2xl">
                          <div className="mb-1 text-xs text-muted-foreground">Tick the serial numbers of the {(-savedVariance).toLocaleString()} unit(s) not found</div>
                          <SerialPicker variantId={line.variant_id} storeId={stk.store_id} count={-savedVariance}
                            value={ticked[line.id] ?? line.serial_nos ?? []} onChange={(v) => tickSerials(line.id, line.counted_qty, v)} />
                        </div>
                      ) : (
                        <div className="max-w-md">
                          <div className="mb-1 text-xs text-muted-foreground">Serial numbers of the {savedVariance.toLocaleString()} unit(s) found (optional).</div>
                          <SerialTextInput id={`found-${line.id}`} quantity={savedVariance}
                            value={foundText[line.id] ?? (line.serial_nos ?? []).join("\n")}
                            onChange={(v) => setFoundText({ ...foundText, [line.id]: v })} />
                          {foundText[line.id] !== undefined && (() => {
                            const list = parseSerialText(foundText[line.id]);
                            const ok = list.length <= savedVariance && repeatedSerials(list).length === 0;
                            return (
                              <button type="button" disabled={!ok}
                                className="mt-1 text-xs font-medium text-primary hover:underline disabled:text-muted-foreground"
                                onClick={async () => { await saveLine(line.id, line.counted_qty, list); setFoundText((t) => { const n = { ...t }; delete n[line.id]; return n; }); }}>
                                Save serial numbers
                              </button>
                            );
                          })()}
                        </div>
                      )}
                    </td>
                  </tr>
                )}
                </Fragment>
              );
            })}
            {stk.lines.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">No items in this store to count.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={dialog === "submit"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Submit stock-take for approval"
        description={`${variances.length} variance(s) will be sent to Departmental Accounting Officer for review. Only lines with a difference will be adjusted when approved.`}
        confirmLabel="Submit"
        onConfirm={() => { submit.mutate(); setDialog(null); return Promise.resolve(); }}
      />
      <ConfirmDialog
        open={dialog === "recall"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Recall stock-take"
        description="Return to draft so you can update the counts."
        confirmLabel="Recall"
        onConfirm={() => { recall.mutate(); setDialog(null); return Promise.resolve(); }}
      />
      <RecordAttachments ownerType="inventory.stocktake" ownerId={id} attach={["inventory.stocktake.create"]} hint="Signed count sheets, photos." className="mt-6 rounded-xl border bg-card p-5" />
    </>
  );
}
