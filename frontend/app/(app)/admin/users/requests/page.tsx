"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, UserPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { EmptyState } from "@/components/patterns/empty-state";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { RoleAssignment, RoleEditor } from "@/components/patterns/role-editor";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useAuth } from "@/components/providers/providers";

export default function AccountRequestsPage() {
  const { can, me } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["account-requests"], queryFn: () => api.get<any[]>("/users/requests") });
  const [open, setOpen] = useState(false);
  const [decide, setDecide] = useState<{ id: string; kind: "approve" | "reject" } | null>(null);
  const [f, setF] = useState({ email: "", fullName: "", jobTitle: "", justification: "" });
  const [roles, setRoles] = useState<RoleAssignment[]>([{ role: "DASO", scopeType: "department", scopeIds: [] }]);
  const refresh = () => qc.invalidateQueries({ queryKey: ["account-requests"] });
  return (
    <>
      <Link href="/admin/users" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Users</Link>
      <PageHeader title="Account requests" description="Departments ask for accounts; the Head of AMU approves." actions={can("iam.user.request") ? <Button onClick={() => setOpen(true)}><UserPlus className="size-4" /> Request an account</Button> : undefined} />
      {q.data?.length === 0 && <EmptyState title="No requests" />}
      <ul className="grid gap-2">
        {q.data?.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{r.full_name} <span className="font-normal text-muted-foreground">· {r.email}</span></p>
              <p className="text-sm text-muted-foreground">Requested by {r.requested_by_name} · {formatDateTime(r.created_at)} · {r.justification}</p>
            </div>
            <StatusBadge status={r.status} />
            {r.status === "pending" && can("iam.user.create") && r.requested_by !== me?.user.id && (
              <>
                <Button size="sm" variant="outline" onClick={() => setDecide({ id: r.id, kind: "reject" })}>Reject</Button>
                <Button size="sm" onClick={() => setDecide({ id: r.id, kind: "approve" })}>Approve</Button>
              </>
            )}
          </li>
        ))}
      </ul>
      <FormDialog open={open} onOpenChange={setOpen} title="Request an account" description="For a colleague in your department." wide disabled={!f.email.includes("@") || f.fullName.length < 2 || f.justification.length < 5 || roles.some((r) => r.scopeType === "department" && !r.scopeIds.length)}
        onSubmit={async () => { await api.post("/users/requests", { email: f.email, fullName: f.fullName, jobTitle: f.jobTitle || undefined, requestedRoles: roles, justification: f.justification, unitId: roles[0]?.scopeIds[0] }); toast.success("Request sent"); refresh(); }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required><Input value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></Field>
          <Field label="Email" required><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        </div>
        <Field label="Job title"><Input value={f.jobTitle} onChange={(e) => setF({ ...f, jobTitle: e.target.value })} /></Field>
        <Field label="Roles needed" required><RoleEditor value={roles} onChange={setRoles} /></Field>
        <Field label="Why is this account needed?" required><Textarea rows={2} value={f.justification} onChange={(e) => setF({ ...f, justification: e.target.value })} /></Field>
      </FormDialog>
      <ConfirmDialog open={!!decide} onOpenChange={(o) => !o && setDecide(null)} title={decide?.kind === "approve" ? "Approve and create the account?" : "Reject this request?"} description={decide?.kind === "approve" ? "The user is created and invited by email." : undefined} askReason={decide?.kind === "reject"} confirmLabel={decide?.kind === "approve" ? "Approve" : "Reject"} destructive={decide?.kind === "reject"}
        onConfirm={async (reason) => { try { await api.post(`/users/requests/${decide!.id}/decision`, { decision: decide!.kind, comment: reason || undefined }); toast.success("Done"); refresh(); } catch (e) { toast.error(errorMessage(e)); throw e; } }} />
    </>
  );
}
