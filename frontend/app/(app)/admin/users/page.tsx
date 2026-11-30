"use client";

import { UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useState, Suspense } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataList } from "@/components/patterns/data-list";
import { Field } from "@/components/patterns/field";
import { FormDialog } from "@/components/patterns/form-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { RoleAssignment, RoleEditor } from "@/components/patterns/role-editor";
import { SimpleSelect } from "@/components/ui/simple-select";
import { api } from "@/lib/api";
import { useOwners } from "@/lib/hooks";
import { useAuth } from "@/components/providers/providers";

export default function UsersPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const owners = useOwners();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ email: "", fullName: "", jobTitle: "", personalNo: "", phone: "", homeUnitId: "" });
  const [roles, setRoles] = useState<RoleAssignment[]>([{ role: "DASO", scopeType: "department", scopeIds: [] }]);
  const ok = f.email.includes("@") && f.fullName.trim().length >= 2 && roles.length > 0 && roles.every((r) => !["department", "store"].includes(r.scopeType) || r.scopeIds.length);
  return (
    <>
      <PageHeader title="Users" description="Accounts are created by the Head of AMU and never deleted — only deactivated, so history stays attributable." actions={
        <>
          <Link href="/admin/users/requests" className="inline-flex h-9 items-center rounded-lg border bg-card px-3 text-sm hover:bg-muted">Account requests</Link>
          {can("iam.user.create") && <Button onClick={() => setOpen(true)}><UserPlus className="size-4" /> New user</Button>}
        </>
      } />
      <Suspense><DataList dataset="users" rowHref={(r) => `/admin/users/${r.__pk}`} /></Suspense>
      <FormDialog open={open} onOpenChange={setOpen} title="New user" description="They receive an email to set a password and set up their authenticator app." submitLabel="Create and invite" disabled={!ok}
        onSubmit={async () => {
          const r = await api.post<{ id: string }>("/users", { email: f.email, fullName: f.fullName, jobTitle: f.jobTitle || undefined, personalNo: f.personalNo || undefined, phone: f.phone || undefined, homeUnitId: f.homeUnitId || null, roles });
          toast.success("User created and invited");
          qc.invalidateQueries({ queryKey: ["query"] });
          router.push(`/admin/users/${r.id}`);
        }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="u-name" required><Input id="u-name" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></Field>
          <Field label="Email" htmlFor="u-email" required hint="Official County address"><Input id="u-email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        </div>
        <details className="group rounded-lg border bg-muted/30 px-3 py-2 text-sm">
          <summary className="cursor-pointer list-none font-medium text-muted-foreground group-open:mb-3">More details (optional)</summary>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Job title" htmlFor="u-title"><Input id="u-title" value={f.jobTitle} onChange={(e) => setF({ ...f, jobTitle: e.target.value })} /></Field>
            <Field label="Personal no." htmlFor="u-pno"><Input id="u-pno" value={f.personalNo} onChange={(e) => setF({ ...f, personalNo: e.target.value })} /></Field>
            <Field label="Phone" htmlFor="u-phone"><Input id="u-phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
            <Field label="Home department" htmlFor="u-home"><SimpleSelect id="u-home" value={f.homeUnitId} onChange={(v) => setF({ ...f, homeUnitId: v })} options={owners.data.map((o) => ({ value: o.id, label: o.name }))} placeholder="Choose…" /></Field>
          </div>
        </details>
        <Field label="Roles and scope" required><RoleEditor value={roles} onChange={setRoles} /></Field>
      </FormDialog>
    </>
  );
}
