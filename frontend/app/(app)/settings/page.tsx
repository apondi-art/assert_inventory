"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/patterns/page-header";
import { api } from "@/lib/api";
import { useRoleLabels } from "@/lib/hooks";
import { useAuth } from "@/components/providers/providers";

export default function SettingsPage() {
  const { me } = useAuth();
  const labels = useRoleLabels();
  const qc = useQueryClient();
  const prefs = useQuery({ queryKey: ["prefs"], queryFn: () => api.get<any[]>("/notifications/preferences") });
  if (!me) return null;
  return (
    <>
      <PageHeader
        title="My account"
        actions={
          <div className="flex gap-2">
            <Link href="/settings/abbreviations" className="inline-flex h-9 items-center rounded-lg border bg-card px-3 text-sm hover:bg-muted">Abbreviations</Link>
            <Link href="/settings/security" className="inline-flex h-9 items-center rounded-lg border bg-card px-3 text-sm hover:bg-muted">Security</Link>
          </div>
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border bg-card p-5">
          <h2 className="mb-3 text-sm font-medium">Profile</h2>
          <p className="font-medium">{me.user.fullName}</p><p className="text-sm text-muted-foreground">{me.user.email}</p>
          <h3 className="mb-2 mt-5 text-xs font-medium uppercase tracking-wider text-muted-foreground">Roles</h3>
          <ul className="grid gap-1.5 text-sm">{me.user.roles.map((r, i) => <li key={i}>{labels.name(r.role)}{r.actingForName && <span className="text-muted-foreground"> — acting for {r.actingForName}</span>}</li>)}</ul>
        </section>
        <section className="rounded-xl border bg-card p-5">
          <h2 className="text-sm font-medium">Email notifications</h2>
          <p className="mt-1 text-sm text-muted-foreground">Choose which optional updates reach your inbox.</p>
          <ul className="mt-4 divide-y">
            {prefs.data?.filter((p) => !p.mandatory).map((p) => (
              <li key={p.eventType} className="flex items-center gap-3 py-3 text-sm">
                <span className="flex-1">{p.description}</span>
                <Switch aria-label={`${p.description} by email`} checked={p.email} onCheckedChange={async (c) => { await api.put(`/notifications/preferences/${p.eventType}`, { inApp: p.inApp, email: c }); qc.invalidateQueries({ queryKey: ["prefs"] }); }} />
              </li>
            ))}
          </ul>
          <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">Approvals, security alerts and deadlines ({prefs.data?.filter((p) => p.mandatory).length ?? 0} kinds) are always on, so nothing important is missed.</p>
        </section>
      </div>
    </>
  );
}
