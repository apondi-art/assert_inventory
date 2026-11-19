"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/patterns/page-header";
import { api } from "@/lib/api";
import { ROLES } from "@/lib/roles";
import { useAuth } from "@/components/providers/providers";

export default function SettingsPage() {
  const { me } = useAuth();
  const qc = useQueryClient();
  const prefs = useQuery({ queryKey: ["prefs"], queryFn: () => api.get<any[]>("/notifications/preferences") });
  if (!me) return null;
  return (
    <>
      <PageHeader title="My account" actions={<Link href="/settings/security" className="inline-flex h-9 items-center rounded-lg border bg-card px-3 text-sm hover:bg-muted">Security</Link>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border bg-card p-5">
          <h2 className="mb-3 text-sm font-medium">Profile</h2>
          <p className="font-medium">{me.user.fullName}</p><p className="text-sm text-muted-foreground">{me.user.email}</p>
          <h3 className="mb-2 mt-5 text-xs font-medium uppercase tracking-wider text-muted-foreground">Roles</h3>
          <ul className="grid gap-1.5 text-sm">{me.user.roles.map((r, i) => <li key={i}>{ROLES[r.role]?.name ?? r.role}{r.actingForName && <span className="text-muted-foreground"> — acting for {r.actingForName}</span>}</li>)}</ul>
        </section>
        <section className="rounded-xl border bg-card p-5">
          <h2 className="mb-3 text-sm font-medium">Notifications</h2>
          <ul className="grid gap-3">
            {prefs.data?.map((p) => (
              <li key={p.eventType} className="flex items-center gap-3 text-sm">
                <span className="flex-1">{p.description}{p.mandatory && <span className="ml-1 text-xs text-muted-foreground">(always on)</span>}</span>
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">Email <Switch aria-label={`${p.description} email`} checked={p.email} disabled={p.mandatory} onCheckedChange={async (c) => { await api.put(`/notifications/preferences/${p.eventType}`, { inApp: p.inApp, email: c }); qc.invalidateQueries({ queryKey: ["prefs"] }); }} /></label>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
