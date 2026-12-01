"use client";
import { CheckCircle2, CircleDashed, Clock, MessageSquare, Pencil, Send, ShieldAlert, Undo2, XCircle } from "lucide-react";
import { StatusBadge } from "@/components/patterns/status-badge";
import { formatDateTime } from "@/lib/format";
import type { WorkflowInstance } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useRoleLabels } from "@/lib/hooks";

const ACTION: Record<string, { label: string; icon: React.ComponentType<{ className?: string }>; tone: string }> = {
  submit: { label: "Submitted", icon: Send, tone: "text-primary" },
  approve: { label: "Approved", icon: CheckCircle2, tone: "text-success" },
  reject: { label: "Rejected", icon: XCircle, tone: "text-destructive" },
  return: { label: "Returned", icon: Undo2, tone: "text-warning-soft-foreground" },
  request_info: { label: "Asked for information", icon: MessageSquare, tone: "text-primary" },
  provide_info: { label: "Provided information", icon: MessageSquare, tone: "text-primary" },
  recall: { label: "Recalled", icon: Undo2, tone: "text-muted-foreground" },
  cancel: { label: "Cancelled", icon: XCircle, tone: "text-muted-foreground" },
  post: { label: "Posted", icon: CheckCircle2, tone: "text-success" },
  post_failed: { label: "Posting failed", icon: ShieldAlert, tone: "text-destructive" },
  reverse: { label: "Reversed", icon: Undo2, tone: "text-muted-foreground" },
  escalate: { label: "Escalated", icon: ShieldAlert, tone: "text-warning-soft-foreground" },
  resolve_exception: { label: "Approver assigned", icon: Pencil, tone: "text-primary" },
};

/** The approval chain with who is due, and the full who-did-what history. */
export function ApprovalSteps({ steps }: { steps: WorkflowInstance["steps"] }) {
  const labels = useRoleLabels();
  return (
    <ol className="grid gap-0">
      {steps.map((s, i) => (
        <li key={s.id} className="relative flex gap-3 pb-5 last:pb-0">
          {i < steps.length - 1 && <span aria-hidden className="absolute left-[11px] top-6 h-[calc(100%-1.5rem)] w-px bg-border" />}
          <span className={cn("relative mt-0.5 grid size-6 shrink-0 place-items-center rounded-full", s.status === "done" ? "bg-success text-white dark:text-black" : s.status === "open" ? "bg-gold text-gold-foreground" : "bg-muted text-muted-foreground")}>
            {s.status === "done" ? <CheckCircle2 className="size-4" aria-hidden /> : s.status === "open" ? <Clock className="size-3.5" aria-hidden /> : <CircleDashed className="size-3.5" aria-hidden />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium">{s.name}</p>
              <StatusBadge status={s.status} />
            </div>
            <p className="text-xs text-muted-foreground">{s.roles.map((r) => labels.name(r)).join(" / ")} · {s.slaHours} working hours</p>
            {s.status === "open" && (
              <p className="mt-1 text-xs">
                {s.eligible.length ? <>Waiting for {s.eligible.map((e) => e.name).join(", ")}</> : <span className="text-destructive">No eligible approver — in the exception queue</span>}
                {s.dueAt && <span className="text-muted-foreground"> · due {formatDateTime(s.dueAt)}</span>}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function ApprovalHistory({ timeline, doneWord }: { timeline: WorkflowInstance["timeline"]; doneWord?: string }) {
  return (
    <ol className="grid gap-4">
      {timeline.map((t) => {
        const a = ACTION[t.action] ?? { label: t.action, icon: CircleDashed, tone: "text-muted-foreground" };
        return (
          <li key={t.id} className="flex gap-3">
            <a.icon className={cn("mt-0.5 size-4 shrink-0", a.tone)} aria-hidden />
            <div className="min-w-0">
              <p className="text-sm">
                <span className="font-medium">{t.action === "post" && doneWord ? doneWord : a.label}</span> by {t.userName ?? "system"}
                {t.actingForName && <span className="text-muted-foreground"> (acting for {t.actingForName})</span>}
              </p>
              {t.comment && <p className="mt-0.5 rounded-md bg-muted px-2.5 py-1.5 text-sm text-foreground/90">{t.comment}</p>}
              <p className="mt-0.5 text-xs text-muted-foreground">
                {formatDateTime(t.at)}
                {t.signature && <span title={t.signature}> · e-signed ({t.signature.slice(0, 8)}…)</span>}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
