"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { EmptyState } from "@/components/patterns/empty-state";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { usePermissionDraft, type Change } from "@/components/permissions/draft-context";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useAuth } from "@/components/providers/providers";
import { cn } from "@/lib/utils";

export default function ChangeRequestsPage() {
  const { can, me } = useAuth();
  const qc = useQueryClient();
  const { roleName, permLabel } = usePermissionDraft();
  const q = useQuery({ queryKey: ["matrix-changes"], queryFn: () => api.get<any[]>("/iam/matrix/changes"), refetchInterval: 20_000 });
  const [decide, setDecide] = useState<{ id: string; kind: "approve" | "reject" } | null>(null);
  return (
    <>
      <Link href="/admin/permissions" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> All roles</Link>
      <PageHeader title="Change requests" description="Every permission change needs a second officer to approve it. You can't approve your own." />
      {q.data?.length === 0 && <EmptyState title="No change requests yet" description="When someone proposes a change to a role, it appears here for review." />}
      <ul className="grid gap-3">
        {q.data?.map((c) => (
          <li key={c.id} className="rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="font-medium">{c.requested_by_name}</p><StatusBadge status={c.status} />
              <span className="text-xs text-muted-foreground">{formatDateTime(c.created_at)}</span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">“{c.reason}”</p>
            <ul className="mt-3 grid gap-1.5 text-sm">
              {(c.changes as Change[]).map((x, i) => (
                <li key={i} className={cn("rounded-md px-2.5 py-1.5", x.grant ? "bg-success-soft text-success-soft-foreground" : "bg-danger-soft text-danger-soft-foreground")}>
                  {x.grant ? "Allow" : "Remove"} <strong>{permLabel(x.permissionKey)}</strong> {x.grant ? "for" : "from"} {roleName(x.role)}
                </li>
              ))}
            </ul>
            {c.status === "pending" && can("iam.matrix.approve") && c.requested_by !== me?.user.id && (
              <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
                <Button variant="outline" onClick={() => setDecide({ id: c.id, kind: "reject" })}>Reject</Button>
                <Button onClick={() => setDecide({ id: c.id, kind: "approve" })}>Approve</Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <ConfirmDialog open={!!decide} onOpenChange={(o) => !o && setDecide(null)} title={decide?.kind === "approve" ? "Approve this change?" : "Reject this change?"} description={decide?.kind === "approve" ? "It takes effect immediately for everyone in those roles." : undefined} confirmLabel={decide?.kind === "approve" ? "Approve" : "Reject"} destructive={decide?.kind === "reject"}
        onConfirm={async () => { try { await api.post(`/iam/matrix/changes/${decide!.id}/decision`, { decision: decide!.kind }); toast.success("Done"); qc.invalidateQueries({ queryKey: ["matrix"] }); qc.invalidateQueries({ queryKey: ["matrix-changes"] }); } catch (e) { toast.error(errorMessage(e)); throw e; } }} />
    </>
  );
}
