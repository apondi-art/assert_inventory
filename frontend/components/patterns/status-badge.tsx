import { AlertTriangle, CheckCircle2, CircleDashed, Clock, Lock, RotateCcw, ShieldAlert, XCircle, Undo2, Ban, Hourglass } from "lucide-react";
import { cn } from "@/lib/utils";
import { humanize } from "@/lib/format";

type Tone = "success" | "warning" | "danger" | "info" | "gold" | "neutral";

const TONES: Record<Tone, string> = {
  success: "bg-success-soft text-success-soft-foreground",
  warning: "bg-warning-soft text-warning-soft-foreground",
  danger: "bg-danger-soft text-danger-soft-foreground",
  info: "bg-info-soft text-info-soft-foreground",
  gold: "bg-gold-soft text-gold-soft-foreground",
  neutral: "bg-muted text-muted-foreground",
};

const MAP: Record<string, { tone: Tone; icon: React.ComponentType<{ className?: string }>; label?: string }> = {
  active: { tone: "success", icon: CheckCircle2 },
  in_stock: { tone: "success", icon: CheckCircle2, label: "In stock" },
  issued: { tone: "info", icon: CircleDashed },
  missing: { tone: "warning", icon: AlertTriangle },
  written_off: { tone: "neutral", icon: Ban, label: "Written off" },
  posted: { tone: "success", icon: CheckCircle2 },
  approved: { tone: "success", icon: CheckCircle2 },
  committed: { tone: "success", icon: CheckCircle2 },
  done: { tone: "success", icon: CheckCircle2 },
  valid: { tone: "success", icon: CheckCircle2 },
  in_approval: { tone: "gold", icon: Hourglass, label: "In approval" },
  open: { tone: "gold", icon: Hourglass },
  pending: { tone: "gold", icon: Clock },
  mapped: { tone: "info", icon: CircleDashed },
  validated: { tone: "info", icon: CheckCircle2 },
  read: { tone: "info", icon: CircleDashed },
  queued: { tone: "neutral", icon: Clock },
  preparing: { tone: "info", icon: Clock },
  ready: { tone: "success", icon: CheckCircle2 },
  running: { tone: "info", icon: Clock },
  returned: { tone: "warning", icon: RotateCcw },
  warning: { tone: "warning", icon: AlertTriangle },
  soft_closed: { tone: "warning", icon: Lock, label: "Soft-closed" },
  locked: { tone: "warning", icon: Lock },
  exception: { tone: "danger", icon: ShieldAlert, label: "No approver" },
  rejected: { tone: "danger", icon: XCircle },
  error: { tone: "danger", icon: XCircle },
  failed: { tone: "danger", icon: XCircle },
  closed: { tone: "neutral", icon: Lock },
  deactivated: { tone: "neutral", icon: Ban },
  cancelled: { tone: "neutral", icon: Ban },
  reversed: { tone: "neutral", icon: Undo2 },
  expired: { tone: "neutral", icon: Clock },
  waiting: { tone: "neutral", icon: CircleDashed },
};

/** Status is never conveyed by colour alone: every badge carries an icon and text (WCAG 1.4.1). */
export function StatusBadge({ status, label, className }: { status: string; label?: string; className?: string }) {
  const m = MAP[status] ?? { tone: "neutral" as Tone, icon: CircleDashed };
  const Icon = m.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", TONES[m.tone], className)}>
      <Icon className="size-3.5" aria-hidden />
      {label ?? m.label ?? humanize(status)}
    </span>
  );
}
