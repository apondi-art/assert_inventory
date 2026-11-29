"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/patterns/empty-state";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { PickMany } from "@/components/patterns/pick-many";
import { StatusBadge } from "@/components/patterns/status-badge";
import { useAuth } from "@/components/providers/providers";
import { api, errorMessage } from "@/lib/api";
import { FORMATS } from "@/lib/exports";
import { formatDate, humanize } from "@/lib/format";
import { useOwners, useRoleLabels } from "@/lib/hooks";
import type { DatasetDef } from "@/lib/types";

interface Rule {
  id: string; name: string; reason: string; roles: string[]; users: string[]; departments: string[]; datasets: string[]; modules: string[]; formats: string[];
  maxRows: number | null; includePersonalData: boolean; startsOn: string | null; endsOn: string | null; active: boolean;
}
type Draft = Omit<Rule, "id" | "maxRows" | "startsOn" | "endsOn"> & { id?: string; maxRows: string; startsOn: string; endsOn: string };
const blank: Draft = { name: "", reason: "", roles: [], users: [], departments: [], datasets: [], modules: [], formats: [], maxRows: "", includePersonalData: false, startsOn: "", endsOn: "", active: true };
const today = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

export default function DownloadRulesPage() {
  const { can } = useAuth();
  const allowed = can("reporting.download_rule.configure");
  const qc = useQueryClient();
  const roles = useRoleLabels();
  const owners = useOwners();
  const rules = useQuery({ queryKey: ["download-rules"], queryFn: () => api.get<Rule[]>("/reporting/download-rules"), enabled: allowed });
  const datasets = useQuery({ queryKey: ["datasets"], queryFn: () => api.get<DatasetDef[]>("/reporting/datasets"), enabled: allowed });
  const users = useQuery({ queryKey: ["users-pick"], queryFn: () => api.get<{ data: { id: string; full_name: string }[] }>("/users", { pageSize: 200, status: "active" }), enabled: allowed });
  const [draft, setDraft] = useState<Draft | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["download-rules"] });

  if (!allowed) return <EmptyState icon={ShieldCheck} title="Not available" description="Only the Head of AMU manages download rules." />;

  const datasetOptions = (datasets.data ?? []).map((d) => ({ value: d.key, label: d.label }));
  const moduleOptions = [...new Set((datasets.data ?? []).map((d) => d.module))].map((m) => ({ value: m, label: humanize(m) }));
  const userOptions = (users.data?.data ?? []).map((u) => ({ value: u.id, label: u.full_name }));
  const departmentOptions = owners.data.map((o) => ({ value: o.id, label: o.name }));
  const formatOptions = FORMATS.map((f) => ({ value: f.value, label: f.label }));
  const names = (ids: string[], options: { value: string; label: string }[]) => ids.map((id) => options.find((o) => o.value === id)?.label ?? id).join(", ");

  /** The rule as a sentence, so it can be checked at a glance. */
  const covers = (r: Rule) => {
    const who = [r.roles.length && names(r.roles, roles.options), r.users.length && names(r.users, userOptions), r.departments.length && `in ${names(r.departments, departmentOptions)}`].filter(Boolean).join("; ") || "Anyone";
    const what = [names(r.datasets, datasetOptions), r.modules.length && `all ${names(r.modules, moduleOptions)} reports`].filter(Boolean).join(", ") || "every report";
    const limits = [r.formats.length && names(r.formats, formatOptions), r.maxRows && `up to ${r.maxRows.toLocaleString("en-KE")} rows`, r.includePersonalData ? "including personal data" : "no personal data",
      r.startsOn && `from ${formatDate(r.startsOn)}`, r.endsOn && `until ${formatDate(r.endsOn)}`].filter(Boolean).join(" · ");
    return { who, what, limits };
  };
  const state = (r: Rule) => (!r.active ? "cancelled" : r.endsOn && r.endsOn < today() ? "expired" : r.startsOn && r.startsOn > today() ? "waiting" : "active");
  const STATE_LABEL: Record<string, string> = { active: "On", cancelled: "Off", expired: "Ended", waiting: "Not started" };
  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  return (
    <>
      <PageHeader
        title="Download rules"
        description="Every download needs approval, except those a rule here releases. Who approves the rest is set in Workflows."
        actions={
          <>
            <Button variant="outline" nativeButton={false} render={<Link href="/admin/workflow?open=EXP" />}>Approval process</Button>
            <Button onClick={() => setDraft(blank)}><Plus className="size-4" /> Add a rule</Button>
          </>
        }
      />
      {rules.error && <p role="alert" className="text-sm text-destructive">{errorMessage(rules.error)}</p>}
      {rules.data?.length === 0 && <EmptyState icon={ShieldCheck} title="No exceptions" description="Every download goes for approval." />}
      <ul className="grid gap-2">
        {rules.data?.map((r) => {
          const c = covers(r);
          return (
            <li key={r.id} className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-3 md:flex-row md:items-center">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium">{r.name}<StatusBadge status={state(r)} label={STATE_LABEL[state(r)]} /></p>
                <p className="mt-0.5 text-sm">{c.who} may download {c.what} without approval.</p>
                <p className="text-sm text-muted-foreground">{c.limits} · Reason: {r.reason}</p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="h-11 md:h-8" onClick={() => setDraft({ ...r, maxRows: r.maxRows ? String(r.maxRows) : "", startsOn: r.startsOn ?? "", endsOn: r.endsOn ?? "" })}><Pencil className="size-3.5" /> Edit</Button>
                <Button variant="ghost" className="h-11 md:h-8" onClick={async () => {
                  try { await api.patch(`/reporting/download-rules/${r.id}`, { active: !r.active }); toast.success(r.active ? "Rule switched off" : "Rule switched on"); await refresh(); }
                  catch (e) { toast.error(errorMessage(e)); }
                }}>{r.active ? "Switch off" : "Switch on"}</Button>
              </div>
            </li>
          );
        })}
      </ul>

      <FormDialog
        open={!!draft}
        onOpenChange={(o) => !o && setDraft(null)}
        title={draft?.id ? "Edit download rule" : "Add a download rule"}
        description="A request is released without approval when it fits everything chosen here. Leave a list empty to allow any. Changes apply to new requests."
        disabled={!draft || draft.name.trim().length < 3 || draft.reason.trim().length < 3}
        onSubmit={async () => {
          const { id, maxRows, startsOn, endsOn, ...rest } = draft!;
          const body = { ...rest, maxRows: maxRows ? Number(maxRows) : null, startsOn: startsOn || null, endsOn: endsOn || null };
          if (id) await api.patch(`/reporting/download-rules/${id}`, body);
          else await api.post("/reporting/download-rules", body);
          toast.success("Rule saved");
          await refresh();
        }}
      >
        {draft && (
          <>
            <Field label="Name" htmlFor="rule-name" required hint="Shown to people when this rule releases their file"><Input id="rule-name" value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. AMU officers, asset lists" /></Field>
            <Field label="Why is this allowed?" htmlFor="rule-reason" required><Textarea id="rule-reason" rows={2} value={draft.reason} onChange={(e) => set({ reason: e.target.value })} /></Field>
            <p className="text-sm font-semibold">Who</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <PickMany label="Roles" options={roles.options} value={draft.roles} onChange={(v) => set({ roles: v })} />
              <PickMany label="People" options={userOptions} value={draft.users} onChange={(v) => set({ users: v })} />
              <PickMany label="Departments" options={departmentOptions} value={draft.departments} onChange={(v) => set({ departments: v })} />
            </div>
            <p className="text-sm font-semibold">What</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <PickMany label="Reports" options={datasetOptions} value={draft.datasets} onChange={(v) => set({ datasets: v })} />
              <PickMany label="Whole categories" options={moduleOptions} value={draft.modules} onChange={(v) => set({ modules: v })} />
              <PickMany label="Formats" options={formatOptions} value={draft.formats} onChange={(v) => set({ formats: v })} />
            </div>
            <p className="text-sm font-semibold">Limits</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="At most this many rows" htmlFor="rule-rows" hint="Empty: no limit"><Input id="rule-rows" type="number" min={1} value={draft.maxRows} onChange={(e) => set({ maxRows: e.target.value })} /></Field>
              <Field label="Starts on" htmlFor="rule-from"><Input id="rule-from" type="date" value={draft.startsOn} onChange={(e) => set({ startsOn: e.target.value })} /></Field>
              <Field label="Ends on" htmlFor="rule-to"><Input id="rule-to" type="date" value={draft.endsOn} onChange={(e) => set({ endsOn: e.target.value })} /></Field>
            </div>
            <label className="flex min-h-11 items-center gap-2.5 text-sm">
              <Checkbox checked={draft.includePersonalData} onCheckedChange={(c) => set({ includePersonalData: !!c })} /> Also release files with unmasked personal data
            </label>
          </>
        )}
      </FormDialog>
    </>
  );
}
