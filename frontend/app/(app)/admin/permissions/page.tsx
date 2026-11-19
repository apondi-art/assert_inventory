"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Lock, Minus } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime, humanize } from "@/lib/format";
import { useAuth } from "@/components/providers/providers";
import { cn } from "@/lib/utils";

interface Matrix { roles: { code: string; shortName: string }[]; permissions: { key: string; module: string; object: string; action: string; statutory: boolean }[]; grants: Record<string, string[]> }
interface Change { role: string; permissionKey: string; grant: boolean }

export default function PermissionsPage() {
  const { can, me } = useAuth();
  const qc = useQueryClient();
  const m = useQuery({ queryKey: ["matrix"], queryFn: () => api.get<Matrix>("/iam/matrix") });
  const changes = useQuery({ queryKey: ["matrix-changes"], queryFn: () => api.get<any[]>("/iam/matrix/changes"), refetchInterval: 20_000 });
  const [draft, setDraft] = useState<Record<string, boolean>>({}); // `${role}|${key}` -> desired
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [decide, setDecide] = useState<{ id: string; kind: "approve" | "reject" } | null>(null);
  const editable = can("iam.matrix.configure");

  const granted = useMemo(() => new Set(Object.entries(m.data?.grants ?? {}).flatMap(([r, ks]) => ks.map((k) => `${r}|${k}`))), [m.data]);
  const pending = Object.entries(draft).filter(([k, v]) => granted.has(k) !== v).map(([k, grant]): Change => { const [role, permissionKey] = k.split("|"); return { role: role!, permissionKey: permissionKey!, grant }; });
  const groups = useMemo(() => {
    const by = new Map<string, Matrix["permissions"]>();
    for (const p of m.data?.permissions ?? []) {
      if (filter && !p.key.includes(filter.toLowerCase())) continue;
      const k = `${p.module}.${p.object}`;
      (by.get(k) ?? by.set(k, []).get(k)!).push(p);
    }
    return [...by];
  }, [m.data, filter]);

  const propose = useMutation({
    mutationFn: () => api.post("/iam/matrix/changes", { changes: pending, reason }),
    onSuccess: () => { toast.success("Sent for review. A second officer must approve it."); setDraft({}); setReason(""); qc.invalidateQueries({ queryKey: ["matrix-changes"] }); },
  });

  return (
    <>
      <PageHeader title="Permissions" description="Who can do what. Changes need a second reviewer (maker-checker) and every change is logged." />
      <Tabs defaultValue="matrix">
        <TabsList>
          <TabsTrigger value="matrix">Role matrix</TabsTrigger>
          <TabsTrigger value="changes">Change requests{changes.data?.some((c) => c.status === "pending") ? " •" : ""}</TabsTrigger>
        </TabsList>
        <TabsContent value="matrix" className="mt-4">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <Input aria-label="Filter permissions" placeholder="Filter, e.g. assets.transfer" value={filter} onChange={(e) => setFilter(e.target.value)} className="max-w-xs bg-card" />
            {pending.length > 0 && (
              <div className="ml-auto flex items-center gap-2">
                <span className="text-sm">{pending.length} change{pending.length > 1 ? "s" : ""}</span>
                <Button variant="ghost" size="sm" onClick={() => setDraft({})}>Discard</Button>
                <Button size="sm" onClick={() => setOpen(true)}>Propose for review</Button>
              </div>
            )}
          </div>
          <div className="overflow-auto rounded-xl border bg-card">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-muted">
                <tr>
                  <th className="sticky left-0 z-20 min-w-64 bg-muted px-3 py-2 text-left font-medium">Permission</th>
                  {m.data?.roles.map((r) => <th key={r.code} className="px-1 py-2 text-center text-xs font-medium"><span title={r.shortName}>{r.code}</span></th>)}
                </tr>
              </thead>
              <tbody>
                {groups.map(([g, perms]) => (
                  <>
                    <tr key={g} className="bg-accent/50"><td colSpan={(m.data?.roles.length ?? 0) + 1} className="sticky left-0 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-accent-foreground">{humanize(g.replace(".", " › "))}</td></tr>
                    {perms.map((p) => (
                      <tr key={p.key} className="border-t hover:bg-muted/40">
                        <td className="sticky left-0 bg-card px-3 py-1.5"><code className="text-xs">{p.action}</code>{p.statutory && <span className="ml-2 inline-flex items-center gap-1 rounded bg-gold-soft px-1.5 text-[11px] text-gold-soft-foreground"><Lock className="size-3" aria-hidden /> statutory</span>}</td>
                        {m.data?.roles.map((r) => {
                          const k = `${r.code}|${p.key}`;
                          const has = k in draft ? draft[k]! : granted.has(k);
                          const changed = k in draft && draft[k] !== granted.has(k);
                          const blocked = p.statutory && r.code === "HAMU";
                          return (
                            <td key={r.code} className={cn("px-1 py-1.5 text-center", changed && "bg-gold-soft")}>
                              {editable && !blocked ? (
                                <Checkbox aria-label={`${r.code} ${p.key}`} checked={has} onCheckedChange={(v) => setDraft((d) => ({ ...d, [k]: !!v }))} />
                              ) : has ? <Check className="mx-auto size-4 text-success" aria-label="Granted" /> : <Minus className="mx-auto size-4 text-muted-foreground/50" aria-label="Not granted" />}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </>
                ))}
              </tbody>
            </table>
          </div>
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
                <ul className="mt-2 flex flex-wrap gap-1.5">{(c.changes as Change[]).map((x, i) => <li key={i} className={cn("rounded-full px-2 py-0.5 text-xs", x.grant ? "bg-success-soft text-success-soft-foreground" : "bg-danger-soft text-danger-soft-foreground")}>{x.grant ? "+" : "−"} {x.role} · {x.permissionKey}</li>)}</ul>
              </li>
            ))}
          </ul>
        </TabsContent>
      </Tabs>
      <FormDialog open={open} onOpenChange={setOpen} title={`Propose ${pending.length} change${pending.length > 1 ? "s" : ""}`} description="A different Head of AMU or AMU Officer must approve before anything changes." submitLabel="Send for review" disabled={reason.trim().length < 5} onSubmit={() => propose.mutateAsync()}>
        <ul className="grid max-h-40 gap-1 overflow-y-auto text-sm">{pending.map((c) => <li key={c.role + c.permissionKey}>{c.grant ? "Grant" : "Remove"} <code className="text-xs">{c.permissionKey}</code> {c.grant ? "to" : "from"} <strong>{c.role}</strong></li>)}</ul>
        <Field label="Reason" htmlFor="why" required><Input id="why" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </FormDialog>
      <ConfirmDialog open={!!decide} onOpenChange={(o) => !o && setDecide(null)} title={decide?.kind === "approve" ? "Approve this change?" : "Reject this change?"} description={decide?.kind === "approve" ? "It takes effect immediately for everyone." : undefined} confirmLabel={decide?.kind === "approve" ? "Approve" : "Reject"} destructive={decide?.kind === "reject"}
        onConfirm={async () => { try { await api.post(`/iam/matrix/changes/${decide!.id}/decision`, { decision: decide!.kind }); toast.success("Done"); qc.invalidateQueries({ queryKey: ["matrix"] }); qc.invalidateQueries({ queryKey: ["matrix-changes"] }); } catch (e) { toast.error(errorMessage(e)); throw e; } }} />
    </>
  );
}
