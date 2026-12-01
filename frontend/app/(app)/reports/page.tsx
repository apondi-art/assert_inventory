"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, Calculator, ChevronDown, Clock, FileSpreadsheet, HardHat, Library, PackageSearch, Scale, Search, Settings2, Table2, Wallet, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { EmptyState } from "@/components/patterns/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/components/providers/providers";
import { api, errorMessage } from "@/lib/api";
import type { DatasetDef } from "@/lib/types";
import { humanize } from "@/lib/format";
import { MAX_RECENT, recentReports } from "@/lib/recent-reports";
import { cn } from "@/lib/utils";

interface Report { href: string; label: string; description?: string; group: string }

/** Which heading each module's reports sit under, in the order people look: assets first, administration last. */
const GROUPS: { name: string; modules: string[]; icon: LucideIcon }[] = [
  { name: "Assets", modules: ["assets"], icon: Library },
  { name: "Valuation", modules: ["valuation"], icon: Calculator },
  { name: "Projects", modules: ["projects"], icon: HardHat },
  { name: "Stock", modules: ["inventory"], icon: PackageSearch },
  { name: "Finance", modules: ["finance_registers"], icon: Wallet },
  { name: "Legal", modules: ["legal_registers"], icon: Scale },
  { name: "Administration", modules: ["iam", "audit", "workflow"], icon: Settings2 },
];
const groupOf = (module: string) => GROUPS.find((g) => g.modules.includes(module))?.name ?? humanize(module);

/**
 * Every report on one screen: names only, grouped in columns. Phones show the group headings and open
 * one at a time. Searching replaces the groups with the matches and what each one contains.
 */
export default function ReportsIndex() {
  const router = useRouter();
  const { can, me } = useAuth();
  const userId = me?.user.id;
  const q = useQuery({ queryKey: ["datasets"], queryFn: () => api.get<DatasetDef[]>("/reporting/datasets") });
  const [search, setSearch] = useState("");
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  // remembered in the browser, so it can only be read after the page has loaded
  useEffect(() => { if (userId) setRecent(recentReports(userId)); }, [userId]);

  const reports: Report[] = (q.data ?? []).map((d) => ({ href: `/reports/${d.key}`, label: d.label, description: d.description, group: groupOf(d.module) }));
  if (can("reporting.treasury.create") || can("reporting.treasury.export")) {
    reports.unshift({ href: "/reports/treasury-pack", label: "Treasury return", description: "Quarterly pack of every register for the County Treasury", group: "Finance" });
  }
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = words.length ? reports.filter((r) => { const text = `${r.label} ${r.description ?? ""} ${r.group}`.toLowerCase(); return words.every((w) => text.includes(w)); }) : [];
  const by = new Map<string, Report[]>();
  for (const r of reports) (by.get(r.group) ?? by.set(r.group, []).get(r.group)!).push(r);
  const order = (name: string) => { const i = GROUPS.findIndex((g) => g.name === name); return i < 0 ? GROUPS.length : i; };
  const groups = [...by].sort(([a], [b]) => order(a) - order(b) || a.localeCompare(b));
  const recentList = recent.map((href) => reports.find((r) => r.href === href)).filter((r): r is Report => !!r).slice(0, MAX_RECENT);

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
        <form className="relative w-full md:w-auto md:max-w-md md:flex-1" role="search" onSubmit={(e) => { e.preventDefault(); if (matches[0]) router.push(matches[0].href); }}>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label="Find a report" placeholder="Find a report…" value={search} onChange={(e) => setSearch(e.target.value)} className="h-11 bg-card pl-9 md:h-10" />
        </form>
      </div>

      {q.error && <p role="alert" className="text-sm text-destructive">{errorMessage(q.error)}</p>}
      {q.isLoading && <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-48 rounded-xl" />)}</div>}
      {q.data && reports.length === 0 && <EmptyState icon={Table2} title="No lists available" description="Your role does not have access to any list yet." />}

      {words.length > 0 ? (
        matches.length === 0 ? (q.data && <EmptyState icon={Search} title="No report matches" description="Try a different word." />) : (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card" aria-label="Matching reports">
            {matches.map((r) => (
              <li key={r.href}>
                <Link href={r.href} className="flex min-h-12 flex-col justify-center gap-x-4 px-4 py-2 hover:bg-muted/60 md:flex-row md:items-center md:justify-start">
                  <span className="font-medium md:w-64 md:shrink-0">{r.label}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{r.description}</span>
                  <span className="hidden shrink-0 text-xs text-muted-foreground md:block">{r.group}</span>
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : (
        <>
          {recentList.length > 0 && (
            <nav aria-label="Recently opened" className="mb-3 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] md:flex-wrap">
              <span className="flex shrink-0 items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground"><Clock className="size-3.5" aria-hidden /> Recent</span>
              {recentList.map((r) => (
                <Link key={r.href} href={r.href} className="flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full border bg-card px-3.5 text-sm font-medium hover:border-primary hover:bg-accent md:min-h-8">{r.label}</Link>
              ))}
            </nav>
          )}
          {/* newspaper columns, so short groups stack under each other and no space is wasted */}
          <div className="gap-3 max-md:divide-y max-md:overflow-hidden max-md:rounded-xl max-md:border max-md:bg-card md:columns-2 lg:columns-3 min-[75rem]:columns-4">
            {groups.map(([name, list]) => {
              const Icon = GROUPS.find((g) => g.name === name)?.icon ?? FileSpreadsheet;
              const open = openGroup === name;
              const heading = (
                <>
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-accent text-primary"><Icon className="size-4" aria-hidden /></span>
                  <span className="flex-1 text-left font-semibold">{name}</span>
                  <span className="tabular text-xs text-muted-foreground">{list.length}</span>
                </>
              );
              return (
                <section key={name} aria-label={name} className="break-inside-avoid md:mb-3 md:overflow-hidden md:rounded-xl md:border md:bg-card">
                  <h2 className="hidden items-center gap-2.5 border-b px-3 py-1.5 text-sm md:flex">{heading}</h2>
                  <h2 className="md:hidden">
                    <button type="button" aria-expanded={open} onClick={() => setOpenGroup(open ? null : name)} className="flex min-h-12 w-full items-center gap-3 px-3 text-[15px]">
                      {heading}
                      <ChevronDown className={cn("size-5 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
                    </button>
                  </h2>
                  <ul className={cn("py-1 max-md:border-t max-md:bg-muted/40", !open && "max-md:hidden")}>
                    {list.map((r) => (
                      <li key={r.href}>
                        <Link href={r.href} title={r.description} className="flex min-h-11 items-center gap-2 px-3 text-sm hover:bg-accent hover:text-accent-foreground md:min-h-[1.75rem]">
                          <span className="min-w-0 flex-1 truncate">{r.label}</span>
                          {r.href === "/reports/treasury-pack" && <Archive className="size-4 shrink-0 text-primary" aria-hidden />}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
