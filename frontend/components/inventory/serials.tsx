"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Hash } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ResponsiveTable } from "@/components/patterns/responsive-table";
import { StatusBadge } from "@/components/patterns/status-badge";
import { api } from "@/lib/api";

/** One serial-numbered unit from GET /inventory/serials. */
export interface SerialUnit {
  id: string;
  serial_no: string;
  status: "in_stock" | "issued";
  received_on: string;
  issued_on?: string | null;
  store_id?: string | null;
  store_name?: string | null;
  grn_id?: string | null;
  grn_doc_no?: string | null;
  requisition_id?: string | null;
  issue_doc_no?: string | null;
  issued_to_dept?: string | null;
  asset_reg_id?: string | null;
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

/** Text box for the serials received on a GRN line, with a running count against the quantity. */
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
        {serials.length} entered{target !== null && ` of ${target}`}
        {repeated.length > 0 && ` · repeated: ${repeated.slice(0, 3).join(", ")}`}
        {target !== null && serials.length > target && " · more than the quantity"}
      </p>
    </div>
  );
}

/** Tick the units, in stock in `storeId`, that leave on an issue or transfer. */
export function SerialPicker({ variantId, storeId, count, value, onChange }: {
  variantId: string; storeId: string; count: number; value: string[]; onChange: (v: string[]) => void;
}) {
  const [filter, setFilter] = useState("");
  const q = useQuery({
    queryKey: ["inventory-serials", { variantId, storeId, status: "in_stock" }],
    queryFn: () => api.get<SerialUnit[]>("/inventory/serials", { variantId, storeId, status: "in_stock" }),
    enabled: !!variantId && !!storeId,
    staleTime: 10_000,
  });
  const units = (q.data ?? []).filter((u) => !filter || u.serial_no.toUpperCase().includes(filter.trim().toUpperCase()));
  const chosen = new Set(value);
  const toggle = (s: string) => onChange(chosen.has(s) ? value.filter((x) => x !== s) : [...value, s]);
  const ok = value.length === count;
  return (
    <div className="space-y-2 rounded-md border p-2">
      <div className="flex items-center gap-2">
        <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find serial…" className="h-7 text-xs" aria-label="Find serial number" />
        <span className={`shrink-0 text-xs ${ok ? "text-muted-foreground" : "text-destructive"}`} aria-live="polite">
          {value.length} of {count} chosen
        </span>
      </div>
      {q.isLoading && <p className="text-xs text-muted-foreground">Loading serial numbers…</p>}
      {!q.isLoading && (q.data ?? []).length === 0 && <p className="text-xs text-muted-foreground">No serial-numbered units of this item are in stock in this store.</p>}
      <div className="grid max-h-40 grid-cols-2 gap-1 overflow-y-auto sm:grid-cols-3">
        {units.map((u) => (
          <label key={u.id} className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 font-mono text-xs hover:bg-muted">
            <input type="checkbox" className="size-3.5" checked={chosen.has(u.serial_no)} onChange={() => toggle(u.serial_no)} />
            {u.serial_no}
          </label>
        ))}
      </div>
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
      {of !== undefined && list.length < of && <span className="text-xs text-destructive">{list.length} of {of} serials entered</span>}
    </span>
  );
}

/** Where each serial-numbered unit of a variant is now, and the documents that moved it. */
export function SerialRegister({ variantId, title }: { variantId: string; title: string }) {
  const [q, setQ] = useState("");
  const list = useQuery({
    queryKey: ["inventory-serials", { variantId, q }],
    queryFn: () => api.get<SerialUnit[]>("/inventory/serials", { variantId, q: q || undefined }),
    staleTime: 15_000,
  });
  const fmt = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" }) : "—");
  return (
    <section className="mt-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Serial numbers — {title}</h2>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find serial…" className="w-48" aria-label={`Find a serial number of ${title}`} />
      </div>
      <ResponsiveTable
        rows={list.data ?? []}
        rowKey={(r) => r.id}
        columns={[
          { key: "serial_no", label: "Serial no.", render: (r) => <span className="font-mono">{r.serial_no}</span> },
          { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
          { key: "store_name", label: "Where", render: (r) => r.status === "in_stock" ? r.store_name : r.issued_to_dept ? `Issued to ${r.issued_to_dept}` : "Issued" },
          { key: "grn_doc_no", label: "Received", render: (r) => r.grn_id ? <Link className="text-primary hover:underline" href={`/registers/inventory/grn/${r.grn_id}`}>{r.grn_doc_no ?? "GRN"}</Link> : "—" },
          { key: "received_on", label: "Received on", render: (r) => fmt(r.received_on) },
          { key: "issue_doc_no", label: "Issued", render: (r) => r.requisition_id ? <Link className="text-primary hover:underline" href={`/registers/inventory/requisitions/${r.requisition_id}`}>{r.issue_doc_no ?? "Issue"}</Link> : "—" },
          { key: "asset_reg_id", label: "Asset", render: (r) => r.asset_reg_id ? <Link className="text-primary hover:underline" href={`/registers/registrations/${r.asset_reg_id}`}>Registration</Link> : "—" },
        ]}
        empty={q ? "No serial number matches." : "No units received yet. Serial numbers are recorded on the GRN."}
      />
    </section>
  );
}
