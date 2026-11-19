"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "@/lib/nav";
import { useAuth } from "@/components/providers/providers";
import { cn } from "@/lib/utils";

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

/** Longest matching href wins so "/approvals/submissions" does not also light up "/approvals". */
function activeHref(pathname: string, hrefs: string[]) {
  return hrefs.filter((h) => isActive(pathname, h)).sort((a, b) => b.length - a.length)[0];
}

export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { canAny } = useAuth();
  const groups = NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.perm || canAny(...i.perm)) })).filter((g) => g.items.length);
  const current = activeHref(pathname, groups.flatMap((g) => g.items.map((i) => i.href)));
  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <Link href="/" onClick={onNavigate} className="flex items-center gap-3 border-b border-sidebar-border px-4 py-4">
        <img src="/crest.png" alt="" width={38} height={38} className="size-[38px] rounded-full bg-white/95 p-0.5" />
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-sm font-semibold">County Government of Kisumu</span>
          <span className="block truncate text-xs text-sidebar-muted">Asset Register</span>
        </span>
      </Link>
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-4">
        {groups.map((g) => (
          <div key={g.label} className="mb-5">
            <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-sidebar-muted">{g.label}</p>
            <ul className="grid gap-0.5">
              {g.items.map((i) => {
                const active = current === i.href;
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
                        "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring",
                        active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-sidebar-foreground/90",
                      )}
                    >
                      {active && <span aria-hidden className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-sidebar-primary" />}
                      <i.icon className={cn("size-4 shrink-0", active ? "text-sidebar-primary" : "text-sidebar-muted")} aria-hidden />
                      <span className="truncate">{i.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <p className="border-t border-sidebar-border px-4 py-3 text-[11px] text-sidebar-muted">Harbour of Prosperity</p>
    </div>
  );
}
