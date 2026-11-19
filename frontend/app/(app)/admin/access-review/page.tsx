"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/patterns/empty-state";
import { PageHeader } from "@/components/patterns/page-header";
import { StatusBadge } from "@/components/patterns/status-badge";
import { api, errorMessage } from "@/lib/api";
import { useRoleLabels } from "@/lib/hooks";
import { useAuth } from "@/components/providers/providers";

const quarter = () => { const d = new Date(); return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`; };

export default function AccessReviewPage() {
  const { can } = useAuth();
  const labels = useRoleLabels();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["access-review"], queryFn: () => api.get<any[]>("/iam/access-reviews/mine") });
  const decide = async (id: string, decision: "keep" | "revoke") => { try { await api.post(`/iam/access-reviews/${id}/decision`, { decision }); qc.invalidateQueries({ queryKey: ["access-review"] }); } catch (e) { toast.error(errorMessage(e)); } };
  return (
    <>
      <PageHeader title="Access review" description="Each quarter, department heads confirm their users and the Head of AMU confirms county roles." actions={can("iam.user.configure") ? <Button variant="outline" onClick={async () => { const r = await api.post<{ created: number }>("/iam/access-reviews/generate", { quarter: quarter() }, {}).catch((e) => { toast.error(errorMessage(e)); return null; }); if (r) { toast.success(`${r.created} review item(s) created for ${quarter()}`); qc.invalidateQueries({ queryKey: ["access-review"] }); } }}>Open review for {quarter()}</Button> : undefined} />
      {q.data?.length === 0 && <EmptyState title="Nothing to review" description="When a review is opened, the users you are responsible for appear here." />}
      <ul className="grid gap-2">
        {q.data?.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3">
            <div className="min-w-0 flex-1"><p className="font-medium">{r.full_name}</p><p className="text-sm text-muted-foreground">{r.email} · {(r.roles as any[]).map((x) => labels.short(x.role)).join(", ")} · {r.quarter}</p></div>
            {r.decision ? <StatusBadge status={r.decision === "keep" ? "approved" : "rejected"} label={r.decision === "keep" ? "Keep" : "Revoke"} /> : <><Button size="sm" variant="outline" onClick={() => decide(r.id, "revoke")}>Revoke</Button><Button size="sm" onClick={() => decide(r.id, "keep")}>Keep access</Button></>}
          </li>
        ))}
      </ul>
    </>
  );
}
