"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { NAV_GROUPS, NAV_MAIN, type NavItem } from "@/lib/nav";
import { useAuth } from "@/components/providers/providers";
import { cn } from "@/lib/utils";

const matches = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));

function NavLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
        "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring",
        active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-sidebar-foreground/90",
      )}
    >
      {active && <span aria-hidden className="absolute inset-y-2 left-0 w-[3px] rounded-r bg-sidebar-primary" />}
      <item.icon className={cn("size-[18px] shrink-0", active ? "text-sidebar-primary" : "text-sidebar-muted")} aria-hidden />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { canAny } = useAuth();
  const visible = (i: NavItem) => !i.perm || canAny(...i.perm);
  const isActive = (i: NavItem) => {
    if (i.except?.some((e) => matches(pathname, e))) return false;
    return matches(pathname, i.href) || !!i.also?.some((a) => matches(pathname, a));
  };
  const main = NAV_MAIN.filter(visible);
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter(visible) })).filter((g) => g.items.length);
  const [manual, setManual] = useState<Record<string, boolean>>({});

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <Link href="/" onClick={onNavigate} className="flex items-center gap-3 border-b border-sidebar-border py-4 pl-4 pr-14">
        <img src="/crest.png" alt="" width={38} height={38} className="size-[38px] shrink-0 rounded-full bg-white/95 p-0.5" />
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-sm font-semibold">County Government of Kisumu</span>
          <span className="block truncate text-xs text-sidebar-muted">Asset Register</span>
        </span>
      </Link>
      <nav aria-label="Main" className="flex-1 overflow-y-auto overscroll-contain px-3 py-4">
        <ul className="grid gap-0.5">
          {main.map((i) => <li key={i.href}><NavLink item={i} active={isActive(i)} onNavigate={onNavigate} /></li>)}
        </ul>
        <div className="my-4 h-px bg-sidebar-border" />
        <ul className="grid gap-1">
          {groups.map((g) => {
            const hasActive = g.items.some(isActive);
            const open = manual[g.label] ?? hasActive;
            return (
              <li key={g.label}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setManual((m) => ({ ...m, [g.label]: !open }))}
                  className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/90 hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-sidebar-ring"
                >
                  <g.icon className={cn("size-[18px] shrink-0", hasActive ? "text-sidebar-primary" : "text-sidebar-muted")} aria-hidden />
                  <span className="flex-1 truncate text-left font-medium">{g.label}</span>
                  <ChevronDown className={cn("size-4 shrink-0 text-sidebar-muted transition-transform", open && "rotate-180")} aria-hidden />
                </button>
                {open && (
                  <ul className="ml-[22px] mt-0.5 grid gap-0.5 border-l border-sidebar-border pl-2">
                    {g.items.map((i) => <li key={i.href}><NavLink item={i} active={isActive(i)} onNavigate={onNavigate} /></li>)}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
