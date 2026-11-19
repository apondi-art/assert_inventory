"use client";

import { AlertTriangle, ArrowLeft, Check, MessageSquareMore, Undo2, X } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ApprovalHistory, ApprovalSteps } from "@/components/patterns/approval-timeline";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { WorkflowInstance } from "@/lib/types";
import { useAuth } from "@/components/providers/providers";

export default function ApprovalDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { me } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["instance", id], queryFn: () => api.get<WorkflowInstance>(`/workflow/instances/${id}`) });
  const [dialog, setDialog] = useState<null | "return" | "reject" | "info" | "approve">(null);
  const i = q.data;
  const open = i?.steps.find((s) => s.status === "open" && s.eligible.some((e) => e.id === me?.user.id));
  const mine = i?.initiatorId === me?.user.id;

  const act = useMutation({
    mutationFn: (b: { action: string; comment?: string }) => api.post<WorkflowInstance>(`/workflow/instances/${id}/act`, { ...b, stepId: open?.id }, { idempotent: true }),
    onSuccess: (r, v) => {
      qc.setQueryData(["instance", id], r);
      qc.invalidateQueries({ queryKey: ["inbox"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(v.action === "approve" ? (r.state === "posted" ? "Approved and posted" : "Approved") : v.action === "return" ? "Returned to the initiator" : v.action === "reject" ? "Rejected" : "Sent");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (q.isLoading) return <Skeleton className="h-96 rounded-xl" />;
  if (!i) return <p className="text-sm text-destructive">{errorMessage(q.error)}</p>;
  return (
    <>
      <Link href="/approvals" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Approvals</Link>
      <PageHeader
        title={i.documentNo ?? i.title ?? "Approval"}
        description={<>{i.title} · {i.documentType} · started by {i.initiatorName} on {formatDateTime(i.startedAt)}</>}
        actions={<StatusBadge status={i.state} />}
      />
      {i.postError && (
        <div role="alert" className="mb-4 flex gap-2 rounded-lg border border-destructive/30 bg-danger-soft px-3 py-2.5 text-sm text-danger-soft-foreground">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> <span><strong>Posting failed:</strong> {i.postError}. It was returned to the last approver to retry.</span>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className="rounded-xl border bg-card p-5" aria-labelledby="chain">
          <h2 id="chain" className="mb-4 text-sm font-medium">Approval route · {i.routeName} (v{i.routeVersion})</h2>
          <ApprovalSteps steps={i.steps} />
          {i.amount && <p className="mt-5 border-t pt-3 text-sm text-muted-foreground">Value <span className="tabular font-medium text-foreground">KES {formatMoney(i.amount)}</span></p>}
        </section>
        <section className="rounded-xl border bg-card p-5" aria-labelledby="hist">
          <h2 id="hist" className="mb-4 text-sm font-medium">History</h2>
          <ApprovalHistory timeline={i.timeline} />
        </section>
      </div>

      {open && (
        <div className="sticky bottom-3 mt-4 flex flex-wrap items-center gap-2 rounded-xl border bg-card/95 p-3 shadow-lg backdrop-blur">
          <p className="mr-auto text-sm"><span className="font-medium">{open.name}</span> — your decision</p>
          <Button variant="outline" onClick={() => setDialog("info")}><MessageSquareMore className="size-4" /> Ask for information</Button>
          {open.canReturn && <Button variant="outline" onClick={() => setDialog("return")}><Undo2 className="size-4" /> Return</Button>}
          <Button variant="destructive" onClick={() => setDialog("reject")}><X className="size-4" /> Reject</Button>
          <Button onClick={() => setDialog("approve")}><Check className="size-4" /> Approve</Button>
        </div>
      )}
      {mine && i.slaPaused && (
        <div className="mt-4 flex items-center justify-between rounded-xl border bg-accent p-3 text-sm">
          <span>An approver asked for more information.</span>
          <Button size="sm" onClick={() => act.mutate({ action: "provide_info", comment: "Information provided" })}>I&apos;ve provided it</Button>
        </div>
      )}

      <ConfirmDialog open={dialog === "approve"} onOpenChange={(o) => !o && setDialog(null)} title="Approve this document?" description={open?.esignRequired ? "Your approval is e-signed. You may be asked to confirm your identity." : undefined} confirmLabel="Approve" onConfirm={async () => { await act.mutateAsync({ action: "approve" }); }} />
      <ConfirmDialog open={dialog === "return"} onOpenChange={(o) => !o && setDialog(null)} title="Return to the initiator" description="They will see your comment, fix the document and submit it again." askReason reasonLabel="What needs fixing?" confirmLabel="Return" onConfirm={async (r) => { await act.mutateAsync({ action: "return", comment: r }); }} />
      <ConfirmDialog open={dialog === "reject"} onOpenChange={(o) => !o && setDialog(null)} title="Reject this document?" description="Rejection closes the document; it cannot be resubmitted." askReason reasonLabel="Reason for rejection" confirmLabel="Reject" destructive onConfirm={async (r) => { await act.mutateAsync({ action: "reject", comment: r }); }} />
      <ConfirmDialog open={dialog === "info"} onOpenChange={(o) => !o && setDialog(null)} title="Ask for more information" description="The approval clock pauses until the initiator responds." askReason reasonLabel="What do you need?" confirmLabel="Send" onConfirm={async (r) => { await act.mutateAsync({ action: "request_info", comment: r }); }} />
    </>
  );
}
