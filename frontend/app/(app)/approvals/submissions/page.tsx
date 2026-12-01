"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Inbox } from "lucide-react";
import { EmptyState } from "@/components/patterns/empty-state";
import { PageHeader } from "@/components/patterns/page-header";
import { TabLinks } from "@/components/patterns/tab-links";
import { StatusBadge } from "@/components/patterns/status-badge";
import { api } from "@/lib/api";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Page } from "@/lib/types";
import { stateLabel } from "@/lib/workflow-words";

export default function SubmissionsPage() {
  const types = useQuery({ queryKey: ["doc-types"], queryFn: () => api.get<{ code: string; name: string }[]>("/workflow/document-types") });
  const q = useQuery({ queryKey: ["submissions"], queryFn: () => api.get<Page<any>>("/workflow/submissions", { pageSize: 50 }) });
  return (
    <>
      <PageHeader title="My submissions" description="Everything you have sent for approval, and where it is now." />
      <TabLinks items={[{ label: "Waiting for me", href: "/approvals" }, { label: "My submissions", href: "/approvals/submissions" }]} />
      {q.data?.data.length === 0 && <EmptyState icon={Inbox} title="Nothing submitted yet" description="Requests you submit for approval will appear here." />}
      <ul className="grid gap-2">
        {q.data?.data.map((r) => (
          <li key={r.id}>
            <Link href={`/approvals/${r.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border bg-card px-4 py-3 transition-shadow hover:shadow-md">
              <span className="grid size-10 place-items-center rounded-lg bg-accent text-accent-foreground"><Inbox className="size-5" aria-hidden /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{r.document_no ?? r.title}</p>
                <p className="truncate text-sm text-muted-foreground">{types.data?.find((t) => t.code === r.document_type)?.name ?? ""} · Submitted {formatDateTime(r.started_at)}{r.post_error ? ` · ${r.post_error}` : ""}</p>
              </div>
              {r.amount && <span className="tabular text-sm">KES {formatMoney(r.amount)}</span>}
              <StatusBadge status={r.state} label={stateLabel(r.document_type, r.state)} />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
