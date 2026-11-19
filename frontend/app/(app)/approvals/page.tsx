"use client";

import { ClipboardCheck } from "lucide-react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/patterns/empty-state";
import { PageHeader } from "@/components/patterns/page-header";
import { TabLinks } from "@/components/patterns/tab-links";
import { Skeleton } from "@/components/ui/skeleton";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/format";
import type { Page } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Row { instance_id: string; document_type: string; document_no: string; title: string; amount: string | null; initiator_name: string; step_name: string; opened_at: string; due_at: string; overdue: boolean; ageHours: number }
const r_title = (c: string) => c;
const age = (h: number) => (h < 1 ? "< 1 h" : h < 24 ? `${h} h` : `${Math.round(h / 24)} d`);

export default function ApprovalsPage() {
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const types = useQuery({ queryKey: ["doc-types"], queryFn: () => api.get<{ code: string; name: string }[]>("/workflow/document-types") });
  const typeName = (c: string) => types.data?.find((t) => t.code === c)?.name ?? r_title(c);
  const q = useQuery({ queryKey: ["inbox", type, page], queryFn: () => api.get<Page<Row>>("/workflow/inbox", { type, page, pageSize: 25 }) });
  return (
    <>
      <PageHeader title="Approvals" description="Requests waiting for you, oldest first." />
      <TabLinks items={[{ label: "Waiting for me", href: "/approvals" }, { label: "My submissions", href: "/approvals/submissions" }]} />
      <div className="mb-3">
        <SearchableSelect className="sm:w-72" aria-label="Filter by asset transaction" value={type || "all"} onChange={(v) => { setType(v === "all" ? "" : v); setPage(1); }} placeholder="All asset transactions" searchPlaceholder="Search asset transactions…" options={[{ value: "all", label: "All asset transactions" }, ...(types.data ?? []).map((t) => ({ value: t.code, label: t.name }))]} />
      </div>
      {q.isLoading && <div className="grid gap-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>}
      {q.data?.data.length === 0 && <EmptyState icon={ClipboardCheck} title="You're all caught up" description="Nothing is waiting for your approval." />}
      <ul className="grid gap-2">
        {q.data?.data.map((r) => (
          <li key={r.instance_id}>
            <Link href={`/approvals/${r.instance_id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border bg-card px-4 py-3 transition-shadow hover:shadow-md">
              <span className="grid size-10 place-items-center rounded-lg bg-accent text-accent-foreground"><ClipboardCheck className="size-5" aria-hidden /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{r.document_no ?? r.title}</p>
                <p className="truncate text-sm text-muted-foreground">{typeName(r.document_type)} · from {r.initiator_name} · {r.step_name}</p>
              </div>
              {r.amount && <span className="tabular text-sm font-medium">KES {formatMoney(r.amount)}</span>}
              <span className={cn("tabular rounded-full px-2 py-0.5 text-xs font-medium", r.overdue ? "bg-danger-soft text-danger-soft-foreground" : "bg-muted text-muted-foreground")}>{r.overdue ? "Overdue · " : ""}{age(r.ageHours)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {q.data && q.data.pages > 1 && (
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <Button variant="outline" size="sm" disabled={page >= q.data.pages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
    </>
  );
}
