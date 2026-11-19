"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/patterns/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermissionDraft } from "@/components/permissions/draft-context";
import { AvatarStack } from "@/components/permissions/role-people";
import { api } from "@/lib/api";

export default function PermissionsOverview() {
  const { matrix, loading, pending } = usePermissionDraft();
  const requests = useQuery({ queryKey: ["matrix-changes"], queryFn: () => api.get<any[]>("/iam/matrix/changes"), refetchInterval: 30_000 });
  const waiting = requests.data?.filter((c) => c.status === "pending").length ?? 0;
  return (
    <>
      <PageHeader
        title="Roles and permissions"
        description="Pick a role to see and change what people in that role can do."
        actions={<Link href="/admin/permissions/requests" className="inline-flex h-9 items-center gap-2 rounded-lg border bg-card px-3 text-sm font-medium hover:bg-muted">Change requests{waiting > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-gold px-1.5 text-xs font-semibold text-gold-foreground">{waiting}</span>}</Link>}
      />
      {loading && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</div>}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {matrix?.roles.map((r) => {
          const edits = pending.filter((c) => c.role === r.code).length;
          return (
            <li key={r.code}>
              <Link href={`/admin/permissions/${r.code}`} className="group flex h-full flex-col rounded-xl border bg-card p-4 transition-shadow hover:shadow-md focus-visible:outline-2">
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"><ShieldCheck className="size-5" aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium leading-snug">{r.name}</p>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{r.description}</p>
                  </div>
                  <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                </div>
                <div className="mt-auto flex items-center gap-3 pt-4 text-xs text-muted-foreground">
                  <AvatarStack role={r.code} />
                  <span>{r.userCount === 0 ? "No one yet" : `${r.userCount} ${r.userCount === 1 ? "person" : "people"}`}</span>
                  <span className="hidden sm:inline">· {r.permissionCount} things allowed</span>
                  {edits > 0 && <span className="ml-auto rounded-full bg-gold-soft px-2 py-0.5 font-medium text-gold-soft-foreground">{edits} unsaved</span>}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
