"use client";

import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/patterns/empty-state";
import { PageHeader } from "@/components/patterns/page-header";
import { TabLinks } from "@/components/patterns/tab-links";
import { StatusBadge } from "@/components/patterns/status-badge";
import { api, downloadFrom, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { toast } from "sonner";

export default function ExportsPage() {
  const q = useQuery({ queryKey: ["exports"], queryFn: () => api.get<any[]>("/reporting/exports"), refetchInterval: 5000 });
  return (
    <>
      <PageHeader title="Exports" description="Large exports run in the background. Download links expire after 24 hours." />
      <TabLinks items={[{ label: "Reports and lists", href: "/reports" }, { label: "My exports", href: "/exports" }]} />
      {q.data?.length === 0 && <EmptyState icon={FileSpreadsheet} title="No background exports" description="Exports over 5,000 rows are prepared in the background and listed here." />}
      <ul className="grid gap-2">
        {q.data?.map((j) => (
          <li key={j.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{j.dataset} <span className="text-muted-foreground">· {String(j.format).toUpperCase()}</span></p>
              <p className="text-sm text-muted-foreground">{formatDateTime(j.created_at)}{j.row_count != null ? ` · ${j.row_count} rows` : ""}{j.error ? ` · ${j.error}` : ""}</p>
            </div>
            <StatusBadge status={j.status} />
            {j.status === "done" && <Button size="sm" onClick={() => downloadFrom(`/reporting/exports/${j.id}/download`, { fallbackName: `${j.dataset}.${j.format}` }).catch((e) => toast.error(errorMessage(e)))}>Download</Button>}
          </li>
        ))}
      </ul>
    </>
  );
}
