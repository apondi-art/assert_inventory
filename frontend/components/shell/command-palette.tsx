"use client";

import { CornerDownLeft, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { api } from "@/lib/api";
import { ALL_NAV_ITEMS } from "@/lib/nav";
import { useAuth } from "@/components/providers/providers";

interface Hit { type: string; id: string; title: string; subtitle?: string; link: string }
interface SearchResult { query: string; direct?: Hit; groups: { type: string; label: string; hits: Hit[] }[] }

function useDebounced<T>(v: T, ms = 220) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

/** ⌘K / Ctrl+K: jump to any page, or search people, departments, asset transactions (and, once built, assets by code or QR text). */
export function CommandPalette() {
  const router = useRouter();
  const { canAny, can } = useAuth();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const q = useDebounced(text.trim());

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const pages = useMemo(() => ALL_NAV_ITEMS.filter((i) => !i.perm || canAny(...i.perm)), [canAny]);
  const search = useQuery({
    queryKey: ["search", q],
    queryFn: () => api.get<SearchResult>("/reporting/search", { q }),
    enabled: open && q.length >= 2 && can("reporting.report.view"),
    staleTime: 10_000,
  });

  useEffect(() => {
    if (search.data?.direct && open) { setOpen(false); router.push(search.data.direct.link); }
  }, [search.data, open, router]);

  const go = (href: string) => { setOpen(false); setText(""); router.push(href); };
  return (
    <>
      <Button variant="outline" className="h-10 w-full max-w-sm justify-start gap-2 bg-card text-muted-foreground" onClick={() => setOpen(true)} aria-label="Search (Ctrl K)">
        <Search className="size-4" />
        <span className="flex-1 text-left text-sm">Search or jump to…</span>
        <kbd className="hidden rounded border bg-muted px-1.5 text-[11px] font-medium sm:inline">Ctrl K</kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen} title="Search" description="Search people, departments, asset transactions and pages">
        <CommandInput value={text} onValueChange={setText} placeholder="Type a name, reference number, asset code…" />
        <CommandList>
          <CommandEmpty>{q.length >= 2 && !search.isFetching ? "Nothing found." : "Keep typing…"}</CommandEmpty>
          {search.data?.groups.map((g) => (
            <CommandGroup key={g.type} heading={g.label}>
              {g.hits.map((h) => (
                <CommandItem key={`${h.type}-${h.id}`} value={`${h.title} ${h.subtitle ?? ""} ${h.id}`} onSelect={() => go(h.link)}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate">{h.title}</p>
                    {h.subtitle && <p className="truncate text-xs text-muted-foreground">{h.subtitle}</p>}
                  </div>
                  <CornerDownLeft className="size-3.5 text-muted-foreground" />
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
          <CommandGroup heading="Go to">
            {pages.map((p) => (
              <CommandItem key={p.href} value={`go ${p.label}`} onSelect={() => go(p.href)}>
                <p.icon className="size-4" /> {p.label}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
