"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, ChevronDown, Lock, Pencil, Search, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useAuth } from "@/components/providers/providers";
import { cn } from "@/lib/utils";

interface Role { code: string; shortName: string; name: string; description: string; scope: string; userCount: number; permissionCount: number }
interface Perm { key: string; label: string; description: string; group: string; statutory: boolean }
interface Matrix { roles: Role[]; permissions: Perm[]; grants: Record<string, string[]> }
interface Change { role: string; permissionKey: string; grant: boolean }

export default function PermissionsPage() {
  const { can, me } = useAuth();
  const qc = useQueryClient();
  const m = useQuery({ queryKey: ["matrix"], queryFn: () => api.get<Matrix>("/iam/matrix") });
  const changes = useQuery({ queryKey: ["matrix-changes"], queryFn: () => api.get<any[]>("/iam/matrix/changes"), refetchInterval: 20_000 });
  const editable = can("iam.matrix.configure");
  const [selected, setSelected] = useState<string | null>(null); // mobile: null = show the role list
  const [desktopRole, setDesktopRole] = useState<string>("");
  const [draft, setDraft] = useState<Record<string, boolean>>({}); // `${role}|${key}` -> wanted
  const [search, setSearch] = useState("");
  const [onlyOn, setOnlyOn] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [review, setReview] = useState(false);
  const [reason, setReason] = useState("");
  const [decide, setDecide] = useState<{ id: string; kind: "approve" | "reject" } | null>(null);
  const [editRole, setEditRole] = useState<Role | null>(null);
  const [editPerm, setEditPerm] = useState<Perm | null>(null);
  const [wording, setWording] = useState({ a: "", b: "", c: "" });

  useEffect(() => { if (m.data && !desktopRole) setDesktopRole(m.data.roles[0]?.code ?? ""); }, [m.data, desktopRole]);
  const current = selected ?? desktopRole;
  const role = m.data?.roles.find((r) => r.code === current);

  const granted = useMemo(() => new Set(Object.entries(m.data?.grants ?? {}).flatMap(([r, ks]) => ks.map((k) => `${r}|${k}`))), [m.data]);
  const has = (r: string, k: string) => (`${r}|${k}` in draft ? draft[`${r}|${k}`]! : granted.has(`${r}|${k}`));
  const pending: Change[] = Object.entries(draft).filter(([k, v]) => granted.has(k) !== v).map(([k, grant]) => { const [r, p] = k.split("|"); return { role: r!, permissionKey: p!, grant }; });
  const pendingHere = pending.filter((c) => c.role === current).length;

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const by = new Map<string, Perm[]>();
    for (const p of m.data?.permissions ?? []) {
      if (q && !`${p.label} ${p.description} ${p.key} ${p.group}`.toLowerCase().includes(q)) continue;
      if (onlyOn && !has(current, p.key)) continue;
      (by.get(p.group) ?? by.set(p.group, []).get(p.group)!).push(p);
    }
    return [...by];
  }, [m.data, search, onlyOn, current, draft]);

  const rolesWith = (key: string) => (m.data?.roles ?? []).filter((r) => has(r.code, key));
  const propose = useMutation({
    mutationFn: () => api.post("/iam/matrix/changes", { changes: pending, reason }),
    onSuccess: () => { toast.success("Sent for review. A second officer must approve it before anything changes."); setDraft({}); setReason(""); qc.invalidateQueries({ queryKey: ["matrix-changes"] }); },
  });
  const nameOf = (code: string) => m.data?.roles.find((r) => r.code === code)?.name ?? code;
  const labelOf = (key: string) => m.data?.permissions.find((p) => p.key === key)?.label ?? key;

  const roleCard = (r: Role) => {
    const changed = pending.filter((c) => c.role === r.code).length;
    const active = r.code === current;
    return (
      <li key={r.code}>
        <button onClick={() => { setSelected(r.code); setDesktopRole(r.code); }} aria-current={active ? "true" : undefined}
          className={cn("flex w-full items-center gap-3 rounded-xl border bg-card px-3.5 py-3 text-left transition-colors hover:bg-muted/60 lg:rounded-lg lg:border-transparent lg:py-2.5", active && "lg:border-primary/40 lg:bg-accent")}>
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-xs font-semibold text-secondary-foreground">{r.code}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{r.name}</span>
            <span className="flex items-center gap-1 truncate text-xs text-muted-foreground"><Users className="size-3" aria-hidden />{r.userCount} {r.userCount === 1 ? "person" : "people"} · {r.permissionCount} permissions</span>
          </span>
          {changed > 0 && <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold-soft-foreground">{changed} changed</span>}
        </button>
      </li>
    );
  };

  return (
    <>
      <PageHeader title="Permissions" description="Choose a role, then switch on what people in that role are allowed to do. Changes are reviewed by a second officer before they take effect." />
      <Tabs defaultValue="roles">
        <TabsList>
          <TabsTrigger value="roles">Roles and permissions</TabsTrigger>
          <TabsTrigger value="changes">Change requests{changes.data?.some((c) => c.status === "pending") ? " •" : ""}</TabsTrigger>
        </TabsList>

        <TabsContent value="roles" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
            <nav aria-label="Roles" className={cn(selected ? "hidden lg:block" : "block")}>
              <p className="mb-2 px-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">Roles</p>
              <ul className="grid gap-2 lg:gap-0.5 lg:rounded-xl lg:border lg:bg-card lg:p-1.5">{m.data?.roles.map(roleCard)}</ul>
            </nav>

            {role && (
              <section aria-labelledby="role-h" className={cn("min-w-0", selected ? "block" : "hidden lg:block")}>
                <button className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground lg:hidden" onClick={() => setSelected(null)}><ArrowLeft className="size-4" /> All roles</button>
                <div className="rounded-xl border bg-card p-4 sm:p-5">
                  <div className="flex items-start gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">{role.code}</span>
                    <div className="min-w-0 flex-1">
                      <h2 id="role-h" className="text-lg font-semibold leading-tight">{role.name}</h2>
                      <p className="mt-1 text-sm text-muted-foreground">{role.description}</p>
                      <p className="mt-1.5 text-xs text-muted-foreground">Sees: {role.scope} · {role.userCount} {role.userCount === 1 ? "person holds" : "people hold"} this role</p>
                    </div>
                    {editable && <Button variant="ghost" size="icon" aria-label={`Edit the name and description of ${role.name}`} onClick={() => { setEditRole(role); setWording({ a: role.name, b: role.shortName, c: role.description }); }}><Pencil className="size-4" /></Button>}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <div className="relative min-w-52 flex-1">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                      <Input aria-label="Search permissions" placeholder="Search, e.g. “transfer” or “export”" value={search} onChange={(e) => setSearch(e.target.value)} className="h-10 pl-8" />
                    </div>
                    <label className="flex h-10 items-center gap-2 rounded-lg border px-3 text-sm"><Switch checked={onlyOn} onCheckedChange={setOnlyOn} aria-label="Show only what this role can do" /> Only what it can do</label>
                  </div>
                </div>

                <div className="mt-3 grid gap-3 pb-24">
                  {groups.length === 0 && <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">No permissions match.</p>}
                  {groups.map(([group, perms]) => {
                    const on = perms.filter((p) => has(role.code, p.key)).length;
                    const open = !collapsed.has(group) || !!search;
                    return (
                      <section key={group} className="overflow-hidden rounded-xl border bg-card" aria-label={group}>
                        <button className="flex w-full items-center gap-2 bg-muted/50 px-4 py-3 text-left" aria-expanded={open}
                          onClick={() => setCollapsed((c) => { const n = new Set(c); if (n.has(group)) n.delete(group); else n.add(group); return n; })}>
                          <ChevronDown className={cn("size-4 shrink-0 transition-transform", !open && "-rotate-90")} aria-hidden />
                          <span className="flex-1 text-sm font-semibold">{group}</span>
                          <span className={cn("tabular rounded-full px-2 py-0.5 text-xs", on ? "bg-info-soft text-info-soft-foreground" : "bg-muted text-muted-foreground")}>{on} of {perms.length}</span>
                        </button>
                        {open && (
                          <ul className="divide-y">
                            {perms.map((p) => {
                              const k = `${role.code}|${p.key}`;
                              const value = has(role.code, p.key);
                              const changed = k in draft && draft[k] !== granted.has(k);
                              const blocked = p.statutory && role.code === "HAMU";
                              const others = rolesWith(p.key).filter((r) => r.code !== role.code);
                              return (
                                <li key={p.key} className={cn("flex items-start gap-3 px-4 py-3", changed && "bg-gold-soft/70")}>
                                  <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                                    <span className="min-w-0 flex-1">
                                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                        <span className="text-sm font-medium">{p.label}</span>
                                        {p.statutory && <span className="inline-flex items-center gap-1 rounded bg-gold-soft px-1.5 text-[11px] text-gold-soft-foreground"><Lock className="size-3" aria-hidden />Named officers only</span>}
                                        {changed && <span className="rounded bg-gold px-1.5 text-[11px] font-medium text-gold-foreground">{value ? "Will be allowed" : "Will be removed"}</span>}
                                      </span>
                                      <span className="mt-0.5 block text-sm text-muted-foreground">{p.description}</span>
                                      {blocked && <span className="mt-1 block text-xs text-muted-foreground">The Head of AMU cannot hold this by role; assign it to a named officer on their user page.</span>}
                                      <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                                        <code className="text-[11px] text-muted-foreground">{p.key}</code>
                                        <Popover>
                                          <PopoverTrigger render={<button type="button" className="rounded text-xs text-primary underline-offset-4 hover:underline" onClick={(e) => e.preventDefault()}>Who else can do this? ({others.length})</button>} />
                                          <PopoverContent align="start" className="w-72">
                                            <p className="mb-2 text-sm font-medium">{p.label}</p>
                                            {others.length === 0 ? <p className="text-sm text-muted-foreground">No other role.</p> : (
                                              <ul className="grid gap-1.5 text-sm">{others.map((r) => <li key={r.code} className="flex items-center gap-2"><Check className="size-3.5 text-success" aria-hidden />{r.name}</li>)}</ul>
                                            )}
                                            {editable && <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => { setEditPerm(p); setWording({ a: p.label, b: p.description, c: "" }); }}>Edit this wording</Button>}
                                          </PopoverContent>
                                        </Popover>
                                      </span>
                                    </span>
                                    {editable && !blocked ? (
                                      <Switch className="mt-0.5" aria-label={`${role.name}: ${p.label}`} checked={value} onCheckedChange={(v) => setDraft((d) => ({ ...d, [k]: !!v }))} />
                                    ) : (
                                      <span className={cn("mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", value ? "bg-success-soft text-success-soft-foreground" : "bg-muted text-muted-foreground")}>{value ? "Allowed" : "Not allowed"}</span>
                                    )}
                                  </label>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </section>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          {pending.length > 0 && (
            <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 p-3 shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.25)] backdrop-blur lg:left-64">
              <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-2 px-1 sm:px-3">
                <p className="mr-auto text-sm"><strong>{pending.length}</strong> unsaved change{pending.length > 1 ? "s" : ""}{pendingHere !== pending.length && role ? ` (${pendingHere} for ${role.shortName})` : ""}</p>
                <Button variant="ghost" onClick={() => setDraft({})}>Discard</Button>
                <Button onClick={() => setReview(true)}>Review and send</Button>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="changes" className="mt-4">
          <ul className="grid gap-2">
            {changes.data?.length === 0 && <li className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">No change requests yet.</li>}
            {changes.data?.map((c) => (
              <li key={c.id} className="rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{c.requested_by_name}</p><StatusBadge status={c.status} /><span className="text-xs text-muted-foreground">{formatDateTime(c.created_at)}</span>
                  {c.status === "pending" && can("iam.matrix.approve") && c.requested_by !== me?.user.id && (
                    <span className="ml-auto flex gap-2"><Button size="sm" variant="outline" onClick={() => setDecide({ id: c.id, kind: "reject" })}>Reject</Button><Button size="sm" onClick={() => setDecide({ id: c.id, kind: "approve" })}>Approve</Button></span>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{c.reason}</p>
                <ul className="mt-2 grid gap-1 text-sm">{(c.changes as Change[]).map((x, i) => <li key={i} className={cn("rounded-md px-2.5 py-1", x.grant ? "bg-success-soft text-success-soft-foreground" : "bg-danger-soft text-danger-soft-foreground")}>{x.grant ? "Allow" : "Remove"} “{labelOf(x.permissionKey)}” {x.grant ? "for" : "from"} {nameOf(x.role)}</li>)}</ul>
              </li>
            ))}
          </ul>
        </TabsContent>
      </Tabs>

      <FormDialog wide open={review} onOpenChange={setReview} title={`Send ${pending.length} change${pending.length > 1 ? "s" : ""} for review`} description="A different Head of AMU or AMU Officer must approve before anything changes. You'll be asked to confirm it's you." submitLabel="Send for review" disabled={reason.trim().length < 5} onSubmit={() => propose.mutateAsync()}>
        <ul className="grid max-h-56 gap-1.5 overflow-y-auto text-sm">
          {pending.map((c) => <li key={c.role + c.permissionKey} className={cn("rounded-md px-2.5 py-1.5", c.grant ? "bg-success-soft text-success-soft-foreground" : "bg-danger-soft text-danger-soft-foreground")}>{c.grant ? "Allow" : "Remove"} <strong>{labelOf(c.permissionKey)}</strong> {c.grant ? "for" : "from"} {nameOf(c.role)}</li>)}
        </ul>
        <Field label="Why are you making this change?" htmlFor="why" required><Textarea id="why" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </FormDialog>

      <FormDialog open={!!editRole} onOpenChange={(o) => !o && setEditRole(null)} title="Edit role wording" description={`The code (${editRole?.code}) never changes; only how it reads.`} disabled={wording.a.trim().length < 3 || wording.b.trim().length < 2}
        onSubmit={async () => { await api.patch(`/iam/roles/${editRole!.code}`, { name: wording.a, shortName: wording.b, description: wording.c }); toast.success("Saved"); qc.invalidateQueries({ queryKey: ["matrix"] }); }}>
        <Field label="Full name" htmlFor="rn"><Input id="rn" value={wording.a} onChange={(e) => setWording({ ...wording, a: e.target.value })} /></Field>
        <Field label="Short name" htmlFor="rs"><Input id="rs" value={wording.b} onChange={(e) => setWording({ ...wording, b: e.target.value })} /></Field>
        <Field label="Description" htmlFor="rd"><Textarea id="rd" rows={3} value={wording.c} onChange={(e) => setWording({ ...wording, c: e.target.value })} /></Field>
      </FormDialog>
      <FormDialog open={!!editPerm} onOpenChange={(o) => !o && setEditPerm(null)} title="Edit permission wording" description={`The code (${editPerm?.key}) never changes; only how it reads.`} disabled={wording.a.trim().length < 3 || wording.b.trim().length < 3}
        onSubmit={async () => { await api.patch(`/iam/permissions/${editPerm!.key}`, { label: wording.a, description: wording.b }); toast.success("Saved"); qc.invalidateQueries({ queryKey: ["matrix"] }); }}>
        <Field label="Label" htmlFor="pl"><Input id="pl" value={wording.a} onChange={(e) => setWording({ ...wording, a: e.target.value })} /></Field>
        <Field label="What it allows" htmlFor="pd"><Textarea id="pd" rows={3} value={wording.b} onChange={(e) => setWording({ ...wording, b: e.target.value })} /></Field>
      </FormDialog>
      <ConfirmDialog open={!!decide} onOpenChange={(o) => !o && setDecide(null)} title={decide?.kind === "approve" ? "Approve this change?" : "Reject this change?"} description={decide?.kind === "approve" ? "It takes effect immediately for everyone." : undefined} confirmLabel={decide?.kind === "approve" ? "Approve" : "Reject"} destructive={decide?.kind === "reject"}
        onConfirm={async () => { try { await api.post(`/iam/matrix/changes/${decide!.id}/decision`, { decision: decide!.kind }); toast.success("Done"); qc.invalidateQueries({ queryKey: ["matrix"] }); qc.invalidateQueries({ queryKey: ["matrix-changes"] }); } catch (e) { toast.error(errorMessage(e)); throw e; } }} />
    </>
  );
}
