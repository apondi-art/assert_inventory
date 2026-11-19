"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/patterns/empty-state";
import { PageHeader } from "@/components/patterns/page-header";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { NotificationRow, Page } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function NotificationsPage() {
  const qc = useQueryClient();
  const router = useRouter();
  const q = useQuery({ queryKey: ["notifications", "all"], queryFn: () => api.get<Page<NotificationRow>>("/notifications", { pageSize: 100 }) });
  return (
    <>
      <PageHeader title="Notifications" actions={<Button variant="outline" onClick={async () => { await api.post("/notifications/read-all"); qc.invalidateQueries({ queryKey: ["notifications"] }); qc.invalidateQueries({ queryKey: ["unread"] }); }}>Mark all read</Button>} />
      {q.data?.data.length === 0 && <EmptyState icon={Bell} title="No notifications" description="Approvals, reminders and alerts will appear here." />}
      <ul className="grid gap-2">
        {q.data?.data.map((n) => (
          <li key={n.id}>
            <button className={cn("w-full rounded-xl border bg-card px-4 py-3 text-left transition-shadow hover:shadow-md", !n.read_at && "border-primary/40 bg-accent/50")} onClick={async () => { if (!n.read_at) await api.post(`/notifications/${n.id}/read`); qc.invalidateQueries({ queryKey: ["unread"] }); if (n.link) router.push(n.link); }}>
              <p className="font-medium">{n.title}</p>
              <p className="text-sm text-muted-foreground">{n.body}</p>
              <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(n.created_at)}</p>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
