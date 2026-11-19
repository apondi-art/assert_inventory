"use client";

import { ArrowLeft, ChevronDown, Lock, Pencil, Search, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useFocusOpen } from "@/lib/use-focus-open";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { usePermissionDraft, type Perm } from "@/components/permissions/draft-context";
import { RolePeople } from "@/components/permissions/role-people";
import { api } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";
import { cn } from "@/lib/utils";

export default function RolePage() {
  const { role: code } = useParams<{ role: string }>();
  const { matrix, loading, has, isChanged, toggle } = usePermissionDraft();
  const { can } = useAuth();
  const qc = useQueryClient();
  const editable = can("iam.matrix.configure");
  const [open, setOpen] = useState<string | null>(null);
  const focusRef = useFocusOpen(open);
  const [search, setSearch] = useState("");
  const [codes, setCodes] = useState(false);
  const [editRole, setEditRole] = useState(false);
  const [editPerm, setEditPerm] = useState<Perm | null>(null);
  const [w, setW] = useState({ a: "", b: "", c: "" });
  const role = matrix?.roles.find((r) => r.code === code);

  const areas = useMemo(() => {
    const q = search.trim().toLowerCase();
    const by = new Map<string, Perm[]>();
    for (const p of matrix?.permissions ?? []) {
      if (q && !`${p.label} ${p.description} ${p.group}`.toLowerCase().includes(q)) continue;
      (by.get(p.group) ?? by.set(p.group, []).get(p.group)!).push(p);
    }
    return [...by];
  }, [matrix, search]);

  if (loading) return <Skeleton className="h-96 rounded-xl" />;
  if (!role || !matrix) return <p className="text-sm text-muted-foreground">That role does not exist. <Link className="text-primary underline" href="/admin/permissions">Back to roles</Link></p>;
  const total = matrix.permissions.length;
  const allowed = matrix.permissions.filter((p) => has(role.code, p.key)).length;
  const rolesWith = (key: string) => matrix.roles.filter((r) => r.code !== role.code && has(r.code, key));

  return (
    <>
      <Link href="/admin/permissions" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> All roles</Link>

      <header className="mb-5 rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground"><ShieldCheck className="size-5" aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-semibold leading-tight sm:text-2xl">{role.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{role.description}</p>
          </div>
          {editable && <Button variant="ghost" size="icon" aria-label="Edit this role's name and description" onClick={() => { setEditRole(true); setW({ a: role.name, b: role.shortName, c: role.description }); }}><Pencil className="size-4" /></Button>}
        </div>
        <p className="mt-3 text-sm text-muted-foreground">Sees: {role.scope}</p>
        <RolePeople role={role.code} roleName={role.name} />
        <div className="mt-4 border-t pt-4">
          <div className="mb-1.5 flex items-baseline justify-between text-sm"><span className="font-medium">Can do {allowed} of {total} things</span></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="presentation"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(allowed / total) * 100}%` }} /></div>
        </div>
      </header>

      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label="Search permissions" placeholder="Search, e.g. transfer, export, approve" value={search} onChange={(e) => setSearch(e.target.value)} className="h-11 bg-card pl-9" />
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground"><Switch checked={codes} onCheckedChange={setCodes} aria-label="Show technical codes" /> Show technical codes</label>
      </div>

      <div className="grid gap-2">
        {areas.length === 0 && <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">Nothing matches “{search}”.</p>}
        {areas.map(([area, perms]) => {
          const on = perms.filter((p) => has(role.code, p.key)).length;
          const edits = perms.filter((p) => isChanged(role.code, p.key)).length;
          const expanded = open === area || !!search;
          const state = on === 0 ? "Nothing allowed" : on === perms.length ? "Everything allowed" : `${on} of ${perms.length} allowed`;
          return (
            <section key={area} ref={focusRef(area)} className="scroll-mt-20 overflow-hidden rounded-xl border bg-card">
              <button type="button" aria-expanded={expanded} onClick={() => setOpen(open === area ? null : area)} className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40">
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium leading-snug">{area}</span>
                  <span className={cn("block text-sm", on ? "text-foreground/70" : "text-muted-foreground")}>{state}</span>
                </span>
                {edits > 0 && <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold-soft-foreground">{edits} changed</span>}
                <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")} aria-hidden />
              </button>
              {expanded && (
                <ul className="divide-y border-t">
                  {perms.map((p) => {
                    const value = has(role.code, p.key);
                    const changed = isChanged(role.code, p.key);
                    const blocked = p.statutory && role.code === "HAMU";
                    const others = rolesWith(p.key);
                    return (
                      <li key={p.key} className={cn("flex items-start gap-3 px-4 py-3.5", changed && "bg-gold-soft/60")}>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium leading-snug">{p.label}</p>
                          <p className="mt-0.5 text-sm text-muted-foreground">{p.description}</p>
                          {p.statutory && <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-gold-soft-foreground"><Lock className="size-3" aria-hidden /> Given to named officers, not to roles.</p>}
                          {codes && <code className="mt-1 block break-all text-[11px] text-muted-foreground">{p.key}</code>}
                          <Popover>
                            <PopoverTrigger render={<button type="button" className="mt-1.5 text-xs text-primary underline-offset-4 hover:underline">{others.length === 0 ? "Only this role" : `Also allowed for ${others.length} other role${others.length === 1 ? "" : "s"}`}</button>} />
                            <PopoverContent align="start" className="w-72 max-w-[calc(100vw-2rem)]">
                              <p className="mb-2 text-sm font-medium">{p.label}</p>
                              {others.length === 0 ? <p className="text-sm text-muted-foreground">No other role.</p> : <ul className="grid gap-1 text-sm">{others.map((r) => <li key={r.code}>{r.name}</li>)}</ul>}
                              {editable && <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => { setEditPerm(p); setW({ a: p.label, b: p.description, c: "" }); }}>Edit this wording</Button>}
                            </PopoverContent>
                          </Popover>
                        </div>
                        {editable && !blocked ? (
                          <Switch aria-label={p.label} checked={value} onCheckedChange={(v) => toggle(role.code, p.key, !!v)} className="mt-0.5 shrink-0" />
                        ) : (
                          <span className={cn("mt-0.5 shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", value ? "bg-success-soft text-success-soft-foreground" : "bg-muted text-muted-foreground")}>{value ? "Allowed" : "Not allowed"}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      <FormDialog open={editRole} onOpenChange={setEditRole} title="Edit role wording" description="Change how this role is named and described." disabled={w.a.trim().length < 3 || w.b.trim().length < 2}
        onSubmit={async () => { await api.patch(`/iam/roles/${role.code}`, { name: w.a, shortName: w.b, description: w.c }); toast.success("Saved"); qc.invalidateQueries({ queryKey: ["matrix"] }); }}>
        <Field label="Full name" htmlFor="rn"><Input id="rn" value={w.a} onChange={(e) => setW({ ...w, a: e.target.value })} /></Field>
        <Field label="Short name" htmlFor="rs"><Input id="rs" value={w.b} onChange={(e) => setW({ ...w, b: e.target.value })} /></Field>
        <Field label="Description" htmlFor="rd"><Textarea id="rd" rows={3} value={w.c} onChange={(e) => setW({ ...w, c: e.target.value })} /></Field>
      </FormDialog>
      <FormDialog open={!!editPerm} onOpenChange={(o) => !o && setEditPerm(null)} title="Edit permission wording" description={`The code (${editPerm?.key}) never changes; only how it reads.`} disabled={w.a.trim().length < 3 || w.b.trim().length < 3}
        onSubmit={async () => { await api.patch(`/iam/permissions/${editPerm!.key}`, { label: w.a, description: w.b }); toast.success("Saved"); qc.invalidateQueries({ queryKey: ["matrix"] }); }}>
        <Field label="Label" htmlFor="pl"><Input id="pl" value={w.a} onChange={(e) => setW({ ...w, a: e.target.value })} /></Field>
        <Field label="What it allows" htmlFor="pd"><Textarea id="pd" rows={3} value={w.b} onChange={(e) => setW({ ...w, b: e.target.value })} /></Field>
      </FormDialog>
    </>
  );
}
