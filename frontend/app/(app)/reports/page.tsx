"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Table2 } from "lucide-react";
import { PageHeader } from "@/components/patterns/page-header";
import { TabLinks } from "@/components/patterns/tab-links";
import { EmptyState } from "@/components/patterns/empty-state";
import { api } from "@/lib/api";
import type { DatasetDef } from "@/lib/types";
import { humanize } from "@/lib/format";

export default function ReportsIndex() {
  const q = useQuery({ queryKey: ["datasets"], queryFn: () => api.get<DatasetDef[]>("/reporting/datasets") });
  const by = new Map<string, DatasetDef[]>();
  for (const d of q.data ?? []) (by.get(d.module) ?? by.set(d.module, []).get(d.module)!).push(d);
  return (
    <>
      <PageHeader title="Reports and lists" description="Every list in the system can be searched, filtered, saved as a view and exported to Excel, CSV or PDF." />
      <TabLinks items={[{ label: "Reports and lists", href: "/reports" }, { label: "My exports", href: "/exports" }]} />
      {q.data?.length === 0 && <EmptyState icon={Table2} title="No lists available" description="Your role does not have access to any list yet." />}
      {[...by].map(([module, list]) => (
        <section key={module} className="mb-6">
          <h2 className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">{humanize(module)}</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((d) => (
              <Link key={d.key} href={`/reports/${d.key}`} className="rounded-xl border bg-card p-4 transition-shadow hover:shadow-md">
                <p className="font-medium">{d.label}</p>
                <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{d.description ?? `${d.columns.length} columns`}</p>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
