"use client";

import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Hash, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { api } from "@/lib/api";

/** One serial-numbered unit from GET /inventory/serials. */
export interface SerialUnit {
  id: string;
  serial_no: string;
  status: "in_stock" | "issued" | "missing" | "written_off";
  /** Unknown for a unit first recorded when it left a store (#57). */
  received_on: string | null;
  issued_on?: string | null;
  removed_on?: string | null;
  store_id?: string | null;
  /** The store it is in, or the one it left. */
  store_name?: string | null;
  grn_id?: string | null;
  grn_doc_no?: string | null;
  requisition_id?: string | null;
  issue_doc_no?: string | null;
  issued_to_dept?: string | null;
  stocktake_id?: string | null;
  stocktake_doc_no?: string | null;
  stock_loss_id?: string | null;
  /** The store transfer it was first recorded on, if it arrived that way. */
  transfer_id?: string | null;
  transfer_doc_no?: string | null;
  asset_reg_id?: string | null;
}

/** A page of GET /inventory/serials. */
export interface SerialPage {
  rows: SerialUnit[];
  total: number;
  limit: number;
  offset: number;
  /** Whether the variant asked about is tracked by serial number (null without a variant). */
  tracked: boolean | null;
  /** With a variant and a store: units there, and how many have no serial on record. */
  stock: { balance: number; recorded: number; unrecorded: number } | null;
}

/** Split typed or pasted serials: one per line, or separated by commas or semicolons. */
export function parseSerialText(text: string): string[] {
  return text.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
}

/** Serials repeated in a list, ignoring case (the server refuses these). */
export function repeatedSerials(serials: string[]): string[] {
  const seen = new Set<string>();
  const out = new Set<string>();
  for (const s of serials) { const k = s.toUpperCase(); if (seen.has(k)) out.add(s); seen.add(k); }
  return [...out];
}

/** Text box for serials (received on a GRN, or found on a count): optional, up to one per unit. */
export function SerialTextInput({ id, value, onChange, quantity }: {
  id: string; value: string; onChange: (v: string) => void; quantity: number;
}) {
  const serials = parseSerialText(value);
  const repeated = repeatedSerials(serials);
  const target = Number.isInteger(quantity) && quantity > 0 ? quantity : null;
  return (
    <div className="space-y-1">
      <Textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} rows={4}
        placeholder={"One per line, or paste from a scanner or spreadsheet\nSN-0001\nSN-0002"} className="font-mono text-xs" />
      <p className={`text-xs ${repeated.length || (target !== null && serials.length > target) ? "text-destructive" : "text-muted-foreground"}`} aria-live="polite">
        {serials.length} entered{target !== null && ` (up to ${target})`} · optional
        {repeated.length > 0 && ` · repeated: ${repeated.slice(0, 3).join(", ")}`}
        {target !== null && serials.length > target && " · more than the quantity"}
      </p>
    </div>
  );
}

/** Units that must be named when `count` leave a store holding `unrecorded` units with no serial. */
export function serialsNeeded(count: number, unrecorded: number) {
  return Math.max(0, count - unrecorded);
}

/**
 * Tick the units, in stock in `storeId`, that leave on an issue, transfer, count or write-off.
 * Search runs on the server, so every unit can be found however many there are. Units with
 * no serial on record can leave unnamed; the picker says how many must be named.
 * With `onCapturedChange` (issues and transfers), the serials of those unrecorded units can
 * be typed or scanned as they leave, and are added to the register.
 * Renders nothing for a variant that is not tracked by serial number.
 */
export function SerialPicker({ variantId, storeId, count, value, onChange, captured = [], onCapturedChange }: {
  variantId: string; storeId: string; count: number; value: string[]; onChange: (v: string[]) => void;
  captured?: string[]; onCapturedChange?: (v: string[]) => void;
}) {
  const [filter, setFilter] = useState("");
  const [capturedText, setCapturedText] = useState(captured.join("\n"));
  const search = useDeferredValue(filter.trim());
  const q = useQuery({
    queryKey: ["inventory-serials", { variantId, storeId, status: "in_stock", q: search }],
    queryFn: () => api.get<SerialPage>("/inventory/serials", { variantId, storeId, status: "in_stock", q: search || undefined }),
    enabled: !!variantId && !!storeId,
    staleTime: 10_000,
    placeholderData: (prev) => prev,
  });
  if (q.data && !q.data.tracked) return null;
  const units = q.data?.rows ?? [];
  const total = q.data?.total ?? 0;
  const need = q.data?.stock ? serialsNeeded(count, q.data.stock.unrecorded) : 0;
  const chosen = new Set(value);
  const toggle = (s: string) => onChange(chosen.has(s) ? value.filter((x) => x !== s) : [...value, s]);
  const unrecorded = q.data?.stock?.unrecorded ?? 0;
  // Typed serials belong to units with none on record, so there can't be more than those leaving.
  const captureRoom = Math.max(0, Math.min(unrecorded, count - value.length));
  const chosenUpper = new Set(value.map((s) => s.toUpperCase()));
  const alsoChosen = captured.filter((s) => chosenUpper.has(s.toUpperCase()));
  const capturedRepeats = repeatedSerials(captured);
  const ok = value.length >= need && value.length + captured.length <= count;
  return (
    <div className="space-y-2 rounded-md border p-2">
      <div className="flex items-center gap-2">
        <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find serial…" className="h-7 text-xs" aria-label="Find serial number" />
        <span className={`shrink-0 text-xs ${ok ? "text-muted-foreground" : "text-destructive"}`} aria-live="polite">
          {value.length} of {count} chosen{need > 0 && ` · at least ${need}`}{captured.length > 0 && ` · ${captured.length} typed`}
        </span>
      </div>
      {q.data?.stock && q.data.stock.unrecorded > 0 && (
        <p className="text-xs text-muted-foreground">
          {q.data.stock.unrecorded.toLocaleString()} unit{q.data.stock.unrecorded === 1 ? "" : "s"} here {q.data.stock.unrecorded === 1 ? "has" : "have"} no serial on record and can go without one.
        </p>
      )}
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {value.map((s) => (
            <button key={s} type="button" onClick={() => toggle(s)} aria-label={`Remove ${s}`}
              className="inline-flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] text-primary hover:bg-primary/20">
              {s}<X className="size-3" aria-hidden />
            </button>
          ))}
        </div>
      )}
      {q.isLoading && <p className="text-xs text-muted-foreground">Loading serial numbers…</p>}
      {!q.isLoading && total === 0 && (
        <p className="text-xs text-muted-foreground">
          {search ? "No serial number in stock here matches." : "No unit of this item in this store has a serial on record."}
        </p>
      )}
      <div className="grid max-h-40 grid-cols-2 gap-1 overflow-y-auto sm:grid-cols-3">
        {units.map((u) => (
          <label key={u.id} className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 font-mono text-xs hover:bg-muted">
            <input type="checkbox" className="size-3.5" checked={chosen.has(u.serial_no)} onChange={() => toggle(u.serial_no)} />
            {u.serial_no}
          </label>
        ))}
      </div>
      {total > units.length && (
        <p className="text-xs text-muted-foreground">Showing {units.length} of {total.toLocaleString()}. Type part of a serial to find the rest.</p>
      )}
      {onCapturedChange && (captureRoom > 0 || captured.length > 0) && (
        <div className="space-y-1 border-t pt-2">
          <label htmlFor={`capture-${variantId}`} className="text-xs font-medium">
            Serials of units with none on record (optional)
          </label>
          <Textarea id={`capture-${variantId}`} rows={3} value={capturedText}
            onChange={(e) => { setCapturedText(e.target.value); onCapturedChange(parseSerialText(e.target.value)); }}
            placeholder={"Type or scan, one per line\nSN-0001"} className="font-mono text-xs" />
          <p className={`text-xs ${alsoChosen.length || capturedRepeats.length || captured.length > captureRoom ? "text-destructive" : "text-muted-foreground"}`} aria-live="polite">
            {captured.length} typed (up to {captureRoom}). They are added to the serial register.
            {capturedRepeats.length > 0 && ` · repeated: ${capturedRepeats.slice(0, 3).join(", ")}`}
            {alsoChosen.length > 0 && ` · already ticked above: ${alsoChosen.slice(0, 3).join(", ")}`}
            {captured.length > captureRoom && " · more than the units leaving with no serial"}
          </p>
        </div>
      )}
    </div>
  );
}

/** Compact read-only list of serials on a document line. */
export function SerialChips({ serials, of }: { serials: string[] | null | undefined; of?: number }) {
  const list = serials ?? [];
  if (!list.length && of === undefined) return null;
  const shown = list.slice(0, 6);
  return (
    <span className="inline-flex flex-wrap items-center gap-1" title={list.join(", ")}>
      <Hash className="size-3 text-muted-foreground" aria-hidden />
      {shown.map((s) => <span key={s} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">{s}</span>)}
      {list.length > shown.length && <span className="text-xs text-muted-foreground">+{list.length - shown.length} more</span>}
      {of !== undefined && list.length < of && <span className="text-xs text-muted-foreground">{list.length} of {of} with a serial</span>}
    </span>
  );
}

const PAGE = 100;

function where(r: SerialUnit) {
  switch (r.status) {
    case "in_stock": return r.store_name;
    case "issued": return r.issued_to_dept ? `Issued to ${r.issued_to_dept}` : "Issued";
    case "missing": return `Not found in ${r.store_name ?? "the store"}`;
    case "written_off": return `Written off from ${r.store_name ?? "the store"}`;
  }
}

/** Where each serial-numbered unit of a variant is now, and the documents that moved it. Paged; search runs on the server. */
export function SerialRegister({ variantId, title }: { variantId: string; title: string }) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const search = useDeferredValue(q.trim());
  const list = useQuery({
    queryKey: ["inventory-serials", { variantId, q: search, page }],
    queryFn: () => api.get<SerialPage>("/inventory/serials", { variantId, q: search || undefined, limit: PAGE, offset: (page - 1) * PAGE }),
    staleTime: 15_000,
    placeholderData: (prev) => prev,
  });
  const total = list.data?.total ?? 0;
  const fmt = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—");
  return (
    <section className="mt-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Serial numbers — {title}</h2>
        <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Find serial…" className="w-48" aria-label={`Find a serial number of ${title}`} />
      </div>
      <ResponsiveTable
        rows={list.data?.rows ?? []}
        rowKey={(r) => r.id}
        columns={[
          { key: "serial_no", label: "Serial no.", render: (r) => <span className="font-mono">{r.serial_no}</span> },
          { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
          { key: "store_name", label: "Where", render: where },
          {
            key: "grn_doc_no", label: "Received", render: (r) =>
              r.grn_id ? <Link className="text-primary hover:underline" href={`/registers/inventory/grn/${r.grn_id}`}>{r.grn_doc_no ?? "GRN"}</Link>
              : r.transfer_id ? <>Recorded on <Link className="text-primary hover:underline" href={`/registers/inventory/transfers/${r.transfer_id}`}>{r.transfer_doc_no ?? "a transfer"}</Link></>
              : r.stocktake_id ? "Found on a count"
              : r.status === "issued" ? "Recorded at issue"
              : "—",
          },
          { key: "received_on", label: "Received on", render: (r) => fmt(r.received_on) },
          {
            key: "issue_doc_no", label: "Left the store", render: (r) =>
              r.requisition_id ? <Link className="text-primary hover:underline" href={`/registers/inventory/requisitions/${r.requisition_id}`}>{r.issue_doc_no ?? "Issue"}</Link>
              : r.status === "missing" && r.stocktake_id ? <Link className="text-primary hover:underline" href={`/registers/inventory/stocktakes/${r.stocktake_id}`}>{r.stocktake_doc_no ?? "Stock-take"}</Link>
              : r.status === "written_off" && r.stock_loss_id ? <Link className="text-primary hover:underline" href={`/registers/legal/stock-losses/${r.stock_loss_id}`}>Write-off</Link>
              : "—",
          },
          { key: "asset_reg_id", label: "Asset", render: (r) => r.asset_reg_id ? <Link className="text-primary hover:underline" href={`/registers/registrations/${r.asset_reg_id}`}>Registration</Link> : "—" },
        ]}
        empty={search ? "No serial number matches." : "No serial numbers recorded yet. They can be entered on the GRN."}
      />
      {total > PAGE && (
        <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground">
          <span>Showing {(page - 1) * PAGE + 1}–{Math.min(page * PAGE, total)} of {total.toLocaleString()}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <Button size="sm" variant="outline" disabled={page * PAGE >= total} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      )}
    </section>
  );
}
