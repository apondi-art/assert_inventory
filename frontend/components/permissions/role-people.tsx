"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Holders } from "@/components/workflow/route-flow";
import { api } from "@/lib/api";
import { initials } from "@/lib/format";
import { useAuth } from "@/components/providers/providers";
import { cn } from "@/lib/utils";

export function useRoleHolders() {
  return useQuery({ queryKey: ["role-holders"], queryFn: () => api.get<Holders>("/iam/role-holders"), staleTime: 30_000, retry: false });
}

const Avatar = ({ name, className }: { name: string; className?: string }) => (
  <span aria-hidden className={cn("grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-[11px] font-semibold text-secondary-foreground ring-2 ring-card", className)}>{initials(name)}</span>
);

/** Overlapping initials for a card: first three people, then +N. */
export function AvatarStack({ role }: { role: string }) {
  const q = useRoleHolders();
  const people = q.data?.[role] ?? [];
  if (!people.length) return null;
  return (
    <span className="flex items-center -space-x-1.5" aria-hidden>
      {people.slice(0, 3).map((p) => <Avatar key={p.id} name={p.name} />)}
      {people.length > 3 && <span className="grid size-7 place-items-center rounded-full bg-muted text-[11px] font-medium text-muted-foreground ring-2 ring-card">+{people.length - 3}</span>}
    </span>
  );
}

/** "People in this role": all of them up to 5, otherwise the first 3 and a "See all" link. */
export function RolePeople({ role, roleName }: { role: string; roleName: string }) {
  const { can } = useAuth();
  const q = useRoleHolders();
  const [all, setAll] = useState(false);
  const people = q.data?.[role] ?? [];
  const preview = people.length > 5 ? people.slice(0, 3) : people;
  const linkable = can("iam.user.view");
  if (q.isLoading) return <div className="mt-4 h-9 animate-pulse rounded-lg bg-muted" />;
  if (q.isError) return null;
  const row = (p: (typeof people)[number], compact?: boolean) => {
    const body = (
      <>
        <Avatar name={p.name} className={compact ? "" : "size-9 text-xs"} />
        <span className="min-w-0 text-left leading-tight">
          <span className="block truncate text-sm font-medium">{p.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{p.scope}{p.title ? ` · ${p.title}` : ""}</span>
        </span>
      </>
    );
    return linkable ? <Link href={`/admin/users/${p.id}`} className="flex items-center gap-2.5 rounded-lg px-1 py-1 hover:bg-muted/60">{body}</Link> : <div className="flex items-center gap-2.5 px-1 py-1">{body}</div>;
  };
  return (
    <div className="mt-4 border-t pt-4">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">People in this role</p>
      {people.length === 0 ? (
        <p className="text-sm text-muted-foreground">No one holds this role yet.</p>
      ) : (
        <>
          <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">{preview.map((p) => <li key={p.id} className="min-w-0">{row(p, true)}</li>)}</ul>
          {people.length > preview.length && (
            <Button variant="ghost" size="sm" className="mt-1.5 -ml-2" onClick={() => setAll(true)}>See all {people.length} people</Button>
          )}
        </>
      )}
      <Dialog open={all} onOpenChange={setAll}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{roleName}</DialogTitle>
            <DialogDescription>{people.length} people hold this role.</DialogDescription>
          </DialogHeader>
          <ul className="grid max-h-[60vh] gap-0.5 overflow-y-auto">{people.map((p) => <li key={p.id}>{row(p)}</li>)}</ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}
