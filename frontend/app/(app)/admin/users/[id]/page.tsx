"use client";

import { ArrowLeft, KeyRound, Lock, Monitor, Power, ShieldOff } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { RoleAssignment, RoleEditor } from "@/components/patterns/role-editor";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { ROLES } from "@/lib/roles";
import { useOwners } from "@/lib/hooks";
import type { RoleCode } from "@/lib/types";
import { useAuth } from "@/components/providers/providers";

export default function UserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const qc = useQueryClient();
  const owners = useOwners();
  const q = useQuery({ queryKey: ["user", id], queryFn: () => api.get<any>(`/users/${id}`) });
  const sessions = useQuery({ queryKey: ["user-sessions", id], queryFn: () => api.get<any[]>(`/users/${id}/sessions`), enabled: can("iam.session.view") });
  const [dlg, setDlg] = useState<null | "roles" | "deactivate" | "reactivate" | "mfa" | "statutory">(null);
  const [roles, setRoles] = useState<RoleAssignment[]>([]);
  const [reason, setReason] = useState("");
  const [stat, setStat] = useState({ permissionKey: "assets.disposal.statutory_approve", legalBasis: "" });
  const u = q.data;
  useEffect(() => { if (u) setRoles(u.roles.map((r: any) => ({ role: r.role_code as RoleCode, scopeType: r.scope_type, scopeIds: r.scope_ids ?? [] }))); }, [u]);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["user", id] }); qc.invalidateQueries({ queryKey: ["query"] }); qc.invalidateQueries({ queryKey: ["user-sessions", id] }); };
  const useSimple = (path: string, msg: string) => useMutation({ mutationFn: () => api.post(path), onSuccess: () => { toast.success(msg); refresh(); }, onError: (e) => toast.error(errorMessage(e)) });
  const unlock = useSimple(`/users/${id}/unlock`, "Account unlocked");
  const resend = useSimple(`/users/${id}/resend-invite`, "Invitation sent again");

  if (q.isLoading) return <Skeleton className="h-96 rounded-xl" />;
  if (!u) return <p className="text-sm text-destructive">{errorMessage(q.error)}</p>;
  const ownerName = (ids: string[]) => ids.map((i) => owners.data.find((o) => o.id === i)?.name ?? i.slice(0, 8)).join(", ");
  return (
    <>
      <Link href="/admin/users" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Users</Link>
      <PageHeader title={u.full_name} description={<>{u.email}{u.job_title ? ` · ${u.job_title}` : ""}</>} actions={<StatusBadge status={u.status} />} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-4">
          <section className="rounded-xl border bg-card p-5" aria-labelledby="roles-h">
            <div className="mb-3 flex items-center justify-between">
              <h2 id="roles-h" className="text-sm font-medium">Roles and scope</h2>
              {can("iam.role.assign") && <Button size="sm" variant="outline" onClick={() => setDlg("roles")}>Edit roles</Button>}
            </div>
            <ul className="grid gap-2">
              {u.roles.map((r: any) => (
                <li key={r.id} className="rounded-lg bg-muted/50 px-3 py-2 text-sm">
                  <span className="font-medium">{ROLES[r.role_code as RoleCode]?.name ?? r.role_code}</span>
                  <span className="text-muted-foreground"> · {r.scope_type === "department" || r.scope_type === "store" ? ownerName(r.scope_ids) || r.scope_type : r.scope_type === "own" ? "own assets only" : "county-wide"}</span>
                </li>
              ))}
              {u.statutoryGrants?.filter((g: any) => !g.revoked_at).map((g: any) => (
                <li key={g.id} className="rounded-lg bg-gold-soft px-3 py-2 text-sm text-gold-soft-foreground">
                  <span className="font-medium">{g.permission_key}</span> — assigned by name · {g.legal_basis}
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-xl border bg-card p-5" aria-labelledby="sess-h">
            <h2 id="sess-h" className="mb-3 text-sm font-medium">Active sessions</h2>
            {sessions.data?.length === 0 && <p className="text-sm text-muted-foreground">Not signed in anywhere.</p>}
            <ul className="grid gap-2">
              {sessions.data?.map((s) => (
                <li key={s.id} className="flex items-center gap-3 text-sm">
                  <Monitor className="size-4 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{s.ip} · {String(s.user_agent).slice(0, 60)}</span>
                  <span className="text-xs text-muted-foreground">{formatDateTime(s.last_seen_at)}</span>
                  {can("iam.session.revoke") && <Button size="sm" variant="ghost" onClick={async () => { await api.del(`/users/sessions/${s.id}`); refresh(); }}>Revoke</Button>}
                </li>
              ))}
            </ul>
          </section>
        </div>
        <section className="grid content-start gap-3 rounded-xl border bg-card p-5" aria-labelledby="acc-h">
          <h2 id="acc-h" className="text-sm font-medium">Account</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">Two-step</dt><dd>{u.mfa_enabled ? "Enabled" : "Not set up"}</dd>
            <dt className="text-muted-foreground">Last sign-in</dt><dd>{formatDateTime(u.last_login_at)}</dd>
            <dt className="text-muted-foreground">Created</dt><dd>{formatDateTime(u.created_at)}</dd>
            <dt className="text-muted-foreground">Personal no.</dt><dd>{u.personal_no ?? "—"}</dd>
          </dl>
          <div className="mt-2 grid gap-2">
            {u.locked_until && new Date(u.locked_until) > new Date() && can("iam.user.configure") && <Button variant="outline" onClick={() => unlock.mutate()}><Lock className="size-4" /> Unlock account</Button>}
            {u.status === "pending" && can("iam.user.create") && <Button variant="outline" onClick={() => resend.mutate()}>Resend invitation</Button>}
            {can("iam.user.reset_mfa") && <Button variant="outline" onClick={() => setDlg("mfa")}><ShieldOff className="size-4" /> Reset two-step verification</Button>}
            {can("iam.role.assign") && <Button variant="outline" onClick={() => setDlg("statutory")}><KeyRound className="size-4" /> Assign statutory approval…</Button>}
            {can("iam.user.configure") && (u.status === "deactivated"
              ? <Button variant="outline" onClick={() => setDlg("reactivate")}><Power className="size-4" /> Reactivate</Button>
              : <Button variant="outline" className="text-destructive" onClick={() => setDlg("deactivate")}><Power className="size-4" /> Deactivate</Button>)}
          </div>
        </section>
      </div>

      <FormDialog open={dlg === "roles"} onOpenChange={(o) => !o && setDlg(null)} title="Edit roles" description="Removed roles are revoked, not deleted. The user is signed out so the change applies immediately." wide disabled={reason.trim().length < 3}
        onSubmit={async () => { await api.put(`/users/${id}/roles`, { roles: roles.map((r) => ({ role: r.role, scopeType: r.scopeType, scopeIds: r.scopeIds })), reason }); toast.success("Roles updated"); refresh(); setReason(""); }}>
        <RoleEditor value={roles} onChange={setRoles} />
        <Field label="Reason" htmlFor="r-reason" required><Input id="r-reason" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </FormDialog>
      <ConfirmDialog open={dlg === "deactivate"} onOpenChange={(o) => !o && setDlg(null)} title={`Deactivate ${u.full_name}?`} description="They are signed out and cannot sign in. Blocked while they still hold assets, sign-outs or imprest." askReason destructive confirmLabel="Deactivate" onConfirm={async (r) => { await api.post(`/users/${id}/deactivate`, { reason: r }).catch((e) => { toast.error(errorMessage(e)); throw e; }); refresh(); }} />
      <ConfirmDialog open={dlg === "reactivate"} onOpenChange={(o) => !o && setDlg(null)} title={`Reactivate ${u.full_name}?`} askReason confirmLabel="Reactivate" onConfirm={async (r) => { await api.post(`/users/${id}/reactivate`, { reason: r }); refresh(); }} />
      <ConfirmDialog open={dlg === "mfa"} onOpenChange={(o) => !o && setDlg(null)} title="Reset two-step verification?" description="They will set up their authenticator app again at the next sign-in." askReason confirmLabel="Reset" onConfirm={async (r) => { await api.post(`/users/${id}/reset-mfa`, { reason: r }); toast.success("Two-step verification reset"); refresh(); }} />
      <FormDialog open={dlg === "statutory"} onOpenChange={(o) => !o && setDlg(null)} title="Assign a statutory approval" description="Statutory approvals are given to a named officer with a legal basis. The Head of AMU cannot hold them by role or give them to themself." disabled={stat.legalBasis.trim().length < 5}
        onSubmit={async () => { await api.post(`/users/${id}/statutory-grants`, stat); toast.success("Assigned"); refresh(); }}>
        <Field label="Approval"><SimpleSelect value={stat.permissionKey} onChange={(v) => setStat({ ...stat, permissionKey: v })} options={[{ value: "assets.disposal.statutory_approve", label: "Statutory disposal approval" }, { value: "assets.disposal.accounting_officer_approve", label: "Accounting Officer disposal approval" }, { value: "assets.loss.delegated_approve", label: "Losses delegation approval" }]} /></Field>
        <Field label="Legal basis" htmlFor="legal" required hint="e.g. Accounting Officer delegation letter reference"><Input id="legal" value={stat.legalBasis} onChange={(e) => setStat({ ...stat, legalBasis: e.target.value })} /></Field>
      </FormDialog>
    </>
  );
}
