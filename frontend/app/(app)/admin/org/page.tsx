"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, ChevronRight, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { SimpleSelect } from "@/components/ui/simple-select";
import { api } from "@/lib/api";
import { humanize } from "@/lib/format";
import type { OrgUnit } from "@/lib/types";
import { useAuth } from "@/components/providers/providers";
import { cn } from "@/lib/utils";

const KINDS = ["department", "municipality", "directorate", "subcounty", "ward", "station", "building", "room", "store"];

function Node({ unit, kids, byParent, depth, onAdd, canAdd }: { unit: OrgUnit; kids: OrgUnit[]; byParent: Map<string | null, OrgUnit[]>; depth: number; onAdd: (p: OrgUnit) => void; canAdd: boolean }) {
  const [open, setOpen] = useState(depth < 1);
  return (
    <li>
      <div className={cn("group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-muted/60", !unit.active && "opacity-60")} style={{ paddingLeft: `${depth * 20 + 8}px` }}>
        <button className="grid size-5 place-items-center rounded text-muted-foreground" onClick={() => setOpen(!open)} aria-label={open ? "Collapse" : "Expand"} aria-expanded={open} disabled={!kids.length}>
          {kids.length ? <ChevronRight className={cn("size-4 transition-transform", open && "rotate-90")} /> : <span className="size-1.5 rounded-full bg-border" />}
        </button>
        <span className="min-w-0 flex-1 break-words text-sm font-medium leading-snug">{unit.name}</span>
        <code className="hidden text-xs text-muted-foreground sm:inline">{unit.code}</code>
        <span className="hidden rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground sm:inline">{humanize(unit.kind)}</span>
        {unit.is_main_store && <span className="rounded bg-gold-soft px-1.5 py-0.5 text-[11px] text-gold-soft-foreground">Main store</span>}
        {!unit.active && <StatusBadge status="deactivated" />}
        {canAdd && <Button size="icon" variant="ghost" className="size-7 opacity-0 focus-visible:opacity-100 group-hover:opacity-100" aria-label={`Add under ${unit.name}`} onClick={() => onAdd(unit)}><Plus className="size-4" /></Button>}
      </div>
      {open && kids.length > 0 && <ul>{kids.map((k) => <Node key={k.id} unit={k} kids={byParent.get(k.id) ?? []} byParent={byParent} depth={depth + 1} onAdd={onAdd} canAdd={canAdd} />)}</ul>}
    </li>
  );
}

export default function OrgPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["org-all"], queryFn: () => api.get<OrgUnit[]>("/core/org", { includeInactive: true }) });
  const [parent, setParent] = useState<OrgUnit | null>(null);
  const [f, setF] = useState({ kind: "station", code: "", name: "" });
  const byParent = useMemo(() => { const m = new Map<string | null, OrgUnit[]>(); for (const u of q.data ?? []) (m.get(u.parent_id) ?? m.set(u.parent_id, []).get(u.parent_id)!).push(u); for (const l of m.values()) l.sort((a, b) => a.name.localeCompare(b.name)); return m; }, [q.data]);
  const roots = byParent.get(null) ?? [];
  return (
    <>
      <PageHeader title="Organisation" description="County → Department / Municipality → Directorate → Sub-county / Ward → Station → Building → Room / Store. Nothing is hard-wired; every level is editable here." />
      <div className="rounded-xl border bg-card p-2">
        {q.isLoading && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
        <ul>{roots.map((r) => <Node key={r.id} unit={r} kids={byParent.get(r.id) ?? []} byParent={byParent} depth={0} canAdd={can("core.org.create")} onAdd={(p) => { setParent(p); setF({ kind: p.kind === "county" ? "department" : "station", code: "", name: "" }); }} />)}</ul>
      </div>
      <FormDialog open={!!parent} onOpenChange={(o) => !o && setParent(null)} title={`Add under ${parent?.name}`} disabled={f.code.trim().length < 2 || f.name.trim().length < 2}
        onSubmit={async () => { await api.post("/core/org", { kind: f.kind, code: f.code, name: f.name, parentId: parent!.id }); toast.success("Added"); qc.invalidateQueries({ queryKey: ["org-all"] }); qc.invalidateQueries({ queryKey: ["org"] }); }}>
        <Field label="Type"><SimpleSelect value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={KINDS.map((k) => ({ value: k, label: humanize(k) }))} /></Field>
        <Field label="Code" htmlFor="o-code" required hint="Short, unique within its type"><Input id="o-code" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
        <Field label="Name" htmlFor="o-name" required><Input id="o-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      </FormDialog>
      {!q.isLoading && roots.length === 0 && <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><Building2 className="size-4" /> No organisation loaded.</div>}
    </>
  );
}
