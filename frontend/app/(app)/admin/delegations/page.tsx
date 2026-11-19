"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { EmptyState } from "@/components/patterns/empty-state";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { api, errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useRoleLabels } from "@/lib/hooks";
import { useAuth } from "@/components/providers/providers";

const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export default function DelegationsPage() {
  const { can, me } = useAuth();
  const labels = useRoleLabels();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["delegations"], queryFn: () => api.get<any[]>("/iam/delegations", { all: true }) });
  const users = useQuery({ queryKey: ["users-pick"], queryFn: () => api.get<any>("/users", { pageSize: 200, status: "active" }), enabled: can("iam.delegation.create") });
  const [open, setOpen] = useState(false);
  const myRoles = [...new Set((me?.user.roles ?? []).filter((r) => !r.actingForName).map((r) => r.role))];
  const [f, setF] = useState<{ toUserId: string; roleCode: string; startsAt: string; endsAt: string; reason: string }>(() => ({ toUserId: "", roleCode: String(myRoles[0] ?? ""), startsAt: local(new Date()), endsAt: local(new Date(Date.now() + 7 * 86400_000)), reason: "" }));
  const refresh = () => qc.invalidateQueries({ queryKey: ["delegations"] });
  return (
    <>
      <PageHeader title="Delegations" description="Hand your approval rights to someone for a fixed period (leave, acting appointment). The Head of AMU approves; every approval shows “approved by X acting for Y”." actions={can("iam.delegation.create") ? <Button onClick={() => setOpen(true)}><Plus className="size-4" /> New delegation</Button> : undefined} />
      {q.data?.length === 0 && <EmptyState title="No delegations" />}
      <ul className="grid gap-2">
        {q.data?.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{d.from_name} → {d.to_name} <span className="font-normal text-muted-foreground">· {labels.name(d.role_code)}</span></p>
              <p className="text-sm text-muted-foreground">{formatDate(d.starts_at)} – {formatDate(d.ends_at)} · {d.reason}</p>
            </div>
            <StatusBadge status={d.status} />
            {d.status === "pending" && can("iam.delegation.approve") && d.created_by !== me?.user.id && <Button size="sm" onClick={async () => { try { await api.post(`/iam/delegations/${d.id}/decision`, { decision: "approve" }); refresh(); } catch (e) { toast.error(errorMessage(e)); } }}>Approve</Button>}
            {["pending", "approved"].includes(d.status) && <Button size="sm" variant="ghost" onClick={async () => { await api.post(`/iam/delegations/${d.id}/revoke`); refresh(); }}>Revoke</Button>}
          </li>
        ))}
      </ul>
      <FormDialog open={open} onOpenChange={setOpen} title="New delegation" disabled={!f.toUserId || !f.roleCode || f.reason.trim().length < 3}
        onSubmit={async () => { await api.post("/iam/delegations", { ...f, startsAt: new Date(f.startsAt).toISOString(), endsAt: new Date(f.endsAt).toISOString() }); toast.success("Sent for approval"); refresh(); }}>
        <Field label="Delegate to"><SearchableSelect searchPlaceholder="Search people…" value={f.toUserId} onChange={(v) => setF({ ...f, toUserId: v })} placeholder="Choose a person" options={(users.data?.data ?? []).filter((u: any) => u.id !== me?.user.id).map((u: any) => ({ value: u.id, label: u.full_name }))} /></Field>
        <Field label="Role to delegate"><SimpleSelect value={f.roleCode} onChange={(v) => setF({ ...f, roleCode: v })} options={myRoles.map((r) => ({ value: String(r), label: labels.name(String(r)) }))} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From" htmlFor="d-from"><Input id="d-from" type="datetime-local" value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} /></Field>
          <Field label="Until" htmlFor="d-to" hint="At most 90 days"><Input id="d-to" type="datetime-local" value={f.endsAt} onChange={(e) => setF({ ...f, endsAt: e.target.value })} /></Field>
        </div>
        <Field label="Reason" htmlFor="d-why" required><Input id="d-why" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. annual leave" /></Field>
      </FormDialog>
    </>
  );
}
