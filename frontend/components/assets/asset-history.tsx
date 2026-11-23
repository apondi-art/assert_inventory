"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowLeftRight, BadgeCheck, ClipboardCheck, FileText, LogOut, Pencil, QrCode, Wallet, Wrench } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

interface HistoryEvent { at: string; kind: string; title: string; detail?: string | null; actor?: string | null; link?: string | null }

const ICON: Record<string, typeof Pencil> = { audit: Pencil, approval: BadgeCheck, ledger: Wallet, maintenance: Wrench, signout: LogOut, verification: ClipboardCheck, tag: QrCode, document: FileText };

/** Who did what to this asset and when, newest first, from registration to today. */
export function AssetHistory({ assetId }: { assetId: string }) {
  const q = useQuery({ queryKey: ["asset-history", assetId], queryFn: () => api.get<HistoryEvent[]>(`/assets/assets/${assetId}/history`) });
  if (q.isLoading) return <Skeleton className="h-64 rounded-xl" />;
  if (q.error) return <p className="text-sm text-destructive">{errorMessage(q.error)}</p>;
  const events = q.data ?? [];
  if (!events.length) return <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>;
  return (
    <ol className="relative ml-3 space-y-5 border-l pl-6">
      {events.map((e, i) => {
        const Icon = ICON[e.kind] ?? ArrowLeftRight;
        return (
          <li key={`${e.at}-${i}`} className="relative">
            <span className="absolute -left-[2.15rem] grid size-6 place-items-center rounded-full border bg-card text-muted-foreground"><Icon className="size-3.5" /></span>
            <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
              {e.link ? <Link href={e.link} className="font-medium hover:underline">{e.title}</Link> : <span className="font-medium">{e.title}</span>}
              {e.actor && <span className="text-muted-foreground">by {e.actor}</span>}
            </div>
            <div className="text-xs text-muted-foreground">{formatDateTime(e.at)}</div>
            {e.detail && <div className="mt-1 break-words text-sm text-muted-foreground">{e.detail}</div>}
          </li>
        );
      })}
    </ol>
  );
}
