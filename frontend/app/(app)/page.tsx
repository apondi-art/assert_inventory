"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { KpiTile } from "@/components/patterns/kpi-tile";
import { PageHeader } from "@/components/patterns/page-header";
import { EmptyState } from "@/components/patterns/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { useAuth } from "@/components/providers/providers";
import { LayoutDashboard } from "lucide-react";

interface Tile { key: string; title: string; kind: "number" | "list" | "bars"; link?: string; value?: number | string; hint?: string; items?: { label: string; value: number }[] }

function Bars({ items }: { items: { label: string; value: number }[] }) {
  return (
    <div className="h-44" role="img" aria-label={items.map((i) => `${i.label}: ${i.value}`).join(", ")}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={items} margin={{ top: 4, right: 4, bottom: 0, left: -18 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} stroke="var(--muted-foreground)" />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} stroke="var(--muted-foreground)" />
          <Tooltip cursor={{ fill: "var(--muted)" }} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
          <Bar dataKey="value" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function DashboardPage() {
  const { me } = useAuth();
  const q = useQuery({ queryKey: ["dashboard"], queryFn: () => api.get<Tile[]>("/reporting/dashboard"), refetchInterval: 60_000 });
  const first = me?.user.fullName.split(" ")[0];
  const numbers = q.data?.filter((t) => t.kind === "number") ?? [];
  const charts = q.data?.filter((t) => t.kind === "bars") ?? [];
  return (
    <>
      <PageHeader title={`Welcome${first ? `, ${first}` : ""}`} description="What needs your attention today." />
      {q.isLoading && <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>}
      {q.data?.length === 0 && <EmptyState icon={LayoutDashboard} title="Nothing to show yet" description="Dashboards for your role will appear here as registers are loaded." />}
      {numbers.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {numbers.map((t) => {
            const tone =
              (t.key === "overdue_approvals" || t.key === "exceptions") && Number(t.value) > 0 ? "danger" :
              t.key === "low_stock" && Number(t.value) > 0 ? "warning" :
              t.value === "Intact" ? "success" :
              t.value === "BROKEN" ? "danger" :
              undefined;
            return <KpiTile key={t.key} title={t.title} value={t.value ?? "—"} hint={t.hint} href={t.link} tone={tone} />;
          })}
        </div>
      )}
      {charts.length > 0 && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {charts.map((t) => (
            <section key={t.key} aria-labelledby={`t-${t.key}`} className="rounded-xl border bg-card p-4">
              <div className="mb-2 flex items-center justify-between">
                <h2 id={`t-${t.key}`} className="text-sm font-medium">{t.title}</h2>
                {t.link && <Link href={t.link} className="text-xs text-primary underline-offset-4 hover:underline">Open</Link>}
              </div>
              <Bars items={t.items ?? []} />
            </section>
          ))}
        </div>
      )}
    </>
  );
}
