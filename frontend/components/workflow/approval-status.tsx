"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Info } from "lucide-react";
import { api } from "@/lib/api";
import type { WorkflowInstance } from "@/lib/types";

/**
 * The banner a document shows while it is in approval. It reads the real approval state:
 * a document that nobody is eligible to approve is "waiting for an approver", never "being reviewed".
 * If the viewer cannot read the approval, the module's own wording (`fallback`) is shown.
 */
export function ApprovalStatus({ instanceId, fallback }: { instanceId?: string | null; fallback: React.ReactNode }) {
  const q = useQuery({
    queryKey: ["instance", instanceId],
    queryFn: () => api.get<WorkflowInstance>(`/workflow/instances/${instanceId}`),
    enabled: !!instanceId,
    retry: false,
  });
  const i = q.data;
  const open = i?.steps.find((s) => s.status === "open");
  const link = instanceId ? <> <Link href={`/approvals/${instanceId}`} className="underline underline-offset-2">Track approval →</Link></> : null;

  if (i?.state === "exception" || (i && open && open.eligible.length === 0)) {
    return (
      <div role="status" className="mt-4 flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span><strong>Waiting for an approver.</strong> Nobody is currently able to approve this. The Head of AMU has been told and will choose someone.{link}</span>
      </div>
    );
  }
  const names = open?.eligible.map((e) => e.name).filter(Boolean) ?? [];
  return (
    <div role="status" className="mt-4 flex items-start gap-2 rounded-lg border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-700">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        {names.length > 0 ? <>Waiting for {names.length > 2 ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more` : names.join(" or ")} — {open?.name}.</> : fallback}
        {link}
      </span>
    </div>
  );
}
