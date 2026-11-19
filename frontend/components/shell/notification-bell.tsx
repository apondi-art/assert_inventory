"use client";

import { Bell, CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import type { NotificationRow, Page } from "@/lib/types";
import { cn } from "@/lib/utils";

export function NotificationBell() {
  const router = useRouter();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const count = useQuery({ queryKey: ["unread"], queryFn: () => api.get<{ unread: number }>("/notifications/unread-count"), refetchInterval: 30_000 });
  const list = useQuery({ queryKey: ["notifications", "recent"], queryFn: () => api.get<Page<NotificationRow> & { unread: number }>("/notifications", { pageSize: 8 }), enabled: open });
  const readAll = useMutation({
    mutationFn: () => api.post("/notifications/read-all"),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["unread"] }); qc.invalidateQueries({ queryKey: ["notifications"] }); },
  });
  const unread = count.data?.unread ?? 0;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button variant="ghost" size="icon" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className="relative">
            <Bell className="size-5" />
            {unread > 0 && (
              <span aria-hidden className="absolute -right-0.5 -top-0.5 grid min-w-4.5 place-items-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4.5 text-white">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </Button>
        }
      />
      <PopoverContent align="end" className="w-[22rem] gap-0 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2.5">
          <p className="text-sm font-medium">Notifications</p>
          <Button variant="ghost" size="sm" onClick={() => readAll.mutate()} disabled={!unread}>
            <CheckCheck className="size-4" /> Mark all read
          </Button>
        </div>
        <ul className="max-h-96 overflow-y-auto">
          {list.isLoading && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Loading…</li>}
          {list.data?.data.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted-foreground">You&apos;re all caught up.</li>}
          {list.data?.data.map((n) => (
            <li key={n.id}>
              <button
                className={cn("w-full border-b px-3 py-2.5 text-left transition-colors last:border-0 hover:bg-muted", !n.read_at && "bg-accent/60")}
                onClick={async () => {
                  setOpen(false);
                  if (!n.read_at) await api.post(`/notifications/${n.id}/read`).then(() => qc.invalidateQueries({ queryKey: ["unread"] }));
                  if (n.link) router.push(n.link);
                }}
              >
                <p className="text-sm font-medium leading-snug">{n.title}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.body}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">{timeAgo(n.created_at)}</p>
              </button>
            </li>
          ))}
        </ul>
        <div className="border-t p-1.5">
          <Button variant="ghost" size="sm" className="w-full" onClick={() => { setOpen(false); router.push("/notifications"); }}>
            View all
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
