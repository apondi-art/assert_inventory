"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { EmptyState } from "@/components/patterns/empty-state";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { api, errorMessage } from "@/lib/api";
import { NO_APPROVER, downloadRequest, formatLabel, type ExportRequest } from "@/lib/exports";
import { formatDateTime } from "@/lib/format";

/** What the person should know, or do, about a request. */
function explain(r: ExportRequest): string {
  switch (r.status) {
    case "preparing": return "The file is being prepared.";
    case "in_approval": return r.noApprover ? NO_APPROVER : r.waitingOn ? `Waiting for: ${r.waitingOn}` : "Waiting for an approver.";
    case "ready": return `Download before ${formatDateTime(r.expiresAt!)}${r.releasedBy ? ` · released by “${r.releasedBy}”` : ""}`;
    case "returned": return `Sent back${r.decisionNote ? `: ${r.decisionNote}` : ""}. Make a new request from the report.`;
    case "rejected": return `Rejected${r.decisionNote ? `: ${r.decisionNote}` : ""}`;
    case "cancelled": return "Withdrawn.";
    case "failed": return r.error ?? "The file could not be prepared.";
    case "expired": return "The time to download it has passed. Request it again.";
  }
}

export default function DownloadsPage() {
  const qc = useQueryClient();
  const [withdraw, setWithdraw] = useState<ExportRequest | null>(null);
  const q = useQuery({ queryKey: ["export-requests"], queryFn: () => api.get<ExportRequest[]>("/reporting/export-requests"), refetchInterval: 5000 });
  const refresh = () => qc.invalidateQueries({ queryKey: ["export-requests"] });
  return (
    <>
      <PageHeader title="My downloads" description="Every file you asked for. Once released it can be downloaded for 24 hours." />
      {q.error && <p role="alert" className="text-sm text-destructive">{errorMessage(q.error)}</p>}
      {q.data?.length === 0 && <EmptyState icon={FileSpreadsheet} title="No download requests" description="Open a report and choose Preview & download." />}
      <ul className="grid gap-2">
        {q.data?.map((r) => (
          <li key={r.id} className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-3 md:flex-row md:items-center">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                <Link href={`/reports/${r.dataset}`} className="hover:underline">{r.datasetLabel}</Link>
                <span className="text-muted-foreground">· {formatLabel(r.format)}{r.orientation ? ` ${r.orientation}` : ""} · {r.rows.toLocaleString("en-KE")} rows</span>
                <StatusBadge status={r.status} label={r.status === "in_approval" ? "Waiting for approval" : r.status === "cancelled" ? "Withdrawn" : undefined} />
              </p>
              <p className="mt-0.5 text-sm">{explain(r)}</p>
              <p className="text-sm text-muted-foreground">{r.requestNo ? `${r.requestNo} · ` : ""}{formatDateTime(r.createdAt)} · {r.purpose}</p>
            </div>
            <div className="flex flex-wrap gap-2 empty:hidden">
              {r.instanceId && <Button variant="outline" className="h-11 md:h-8" nativeButton={false} render={<Link href={`/approvals/${r.instanceId}`} />}>Approval</Button>}
              {r.status === "in_approval" && <Button variant="ghost" className="h-11 md:h-8" onClick={() => setWithdraw(r)}>Withdraw</Button>}
              {r.status === "ready" && (
                <Button className="h-11 md:h-8" onClick={() => downloadRequest(r).catch((e) => { toast.error(errorMessage(e)); refresh(); })}>
                  <Download className="size-4" /> Download
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={!!withdraw}
        onOpenChange={(o) => !o && setWithdraw(null)}
        title="Withdraw this request?"
        description="The approver no longer sees it. You can ask again later."
        confirmLabel="Withdraw"
        onConfirm={async () => {
          try {
            await api.post(`/workflow/documents/EXP/${withdraw!.id}/withdraw`, { kind: "cancel" });
            toast.success("Request withdrawn");
          } catch (e) {
            toast.error(errorMessage(e));
          }
          await refresh();
        }}
      />
    </>
  );
}
