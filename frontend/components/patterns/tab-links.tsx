"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Page-level tabs that are real links (deep-linkable, back button works, same on phone and desktop). */
export function TabLinks({ items }: { items: { label: string; href: string }[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Sections" className="mb-5">
      <ul className="flex w-fit max-w-full flex-wrap gap-1 rounded-lg bg-muted p-1">
        {items.map((i) => {
          const active = pathname === i.href;
          return (
            <li key={i.href}>
              <Link href={i.href} aria-current={active ? "page" : undefined} className={cn("block whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors", active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>{i.label}</Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
