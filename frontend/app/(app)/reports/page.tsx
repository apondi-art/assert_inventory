"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Archive, ChevronRight, Search, Table2 } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "@/components/patterns/page-header";
import { TabLinks } from "@/components/patterns/tab-links";
import { EmptyState } from "@/components/patterns/empty-state";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/components/providers/providers";
import { api } from "@/lib/api";
import type { DatasetDef } from "@/lib/types";
import { humanize } from "@/lib/format";

interface ReportCard { href: string; label: string; description?: string; group: string }

/** Module names as people say them; anything not listed is written out from its key. */
const GROUPS: Record<string, string> = { iam: "Users and access", audit: "Oversight", workflow: "Approvals", finance_registers: "Finance registers", legal_registers: "Legal registers" };
/** The order people look in: returns and assets first, administration last. */
const ORDER = ["Treasury", "Assets", "Valuation", "Inventory", "Projects", "Finance registers", "Legal registers"];
const place = (g: string) => { const i = ORDER.indexOf(g); return i < 0 ? ORDER.length : i; };

export default function ReportsIndex() {
  const { can } = useAuth();
  const q = useQuery({ queryKey: ["datasets"], queryFn: () => api.get<DatasetDef[]>("/reporting/datasets") });
  const [search, setSearch] = useState("");

  const cards: ReportCard[] = (q.data ?? []).map((d) => ({ href: `/reports/${d.key}`, label: d.label, description: d.description, group: GROUPS[d.module] ?? humanize(d.module) }));
  if (can("reporting.treasury.create") || can("reporting.treasury.export")) {
    cards.push({ href: "/reports/treasury-pack", label: "Treasury return", description: "Quarterly pack of every register for the County Treasury", group: "Treasury" });
  }
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = cards.filter((c) => { const text = `${c.label} ${c.description ?? ""} ${c.group}`.toLowerCase(); return words.every((w) => text.includes(w)); });
  const by = new Map<string, ReportCard[]>();
  for (const c of found) (by.get(c.group) ?? by.set(c.group, []).get(c.group)!).push(c);
  const groups = [...by].sort(([a], [b]) => place(a) - place(b) || a.localeCompare(b));

  return (
    <>
      <PageHeader title="Reports and lists" description="Every list in the system can be searched, filtered, saved as a view and exported to Excel, CSV or PDF." />
      <TabLinks items={[{ label: "Reports and lists", href: "/reports" }, { label: "My exports", href: "/exports" }]} />
      <div className="relative mb-5 max-w-xl">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input aria-label="Find a report" placeholder="Find a report, e.g. disposals, stock, imprest" value={search} onChange={(e) => setSearch(e.target.value)} className="h-11 bg-card pl-9" />
      </div>
      {q.data && cards.length === 0 && <EmptyState icon={Table2} title="No lists available" description="Your role does not have access to any list yet." />}
      {q.data && cards.length > 0 && found.length === 0 && <EmptyState icon={Search} title="No report matches" description="Try a different word." />}
      {groups.map(([group, list]) => (
        <section key={group} className="mb-6" aria-label={group}>
          <h2 className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">{group}</h2>
          {/* phones: a tight list; wider screens: cards */}
          <ul className="grid divide-y overflow-hidden rounded-xl border bg-card sm:grid-cols-2 sm:gap-3 sm:divide-y-0 sm:overflow-visible sm:border-0 sm:bg-transparent xl:grid-cols-3">
            {list.map((c) => (
              <li key={c.href}>
                <Link href={c.href} className="flex h-full min-h-12 items-center gap-3 px-4 py-2.5 sm:rounded-xl sm:border sm:bg-card sm:py-4 sm:transition-shadow sm:hover:shadow-md">
                  {c.group === "Treasury" && <Archive className="size-5 shrink-0 text-primary" aria-hidden />}
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{c.label}</span>
                    {c.description && <span className="mt-1 hidden text-sm text-muted-foreground sm:line-clamp-2">{c.description}</span>}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground sm:hidden" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
