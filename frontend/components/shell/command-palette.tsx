"use client";

import { CornerDownLeft, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { ALL_NAV_ITEMS } from "@/lib/nav";
import { useListNav } from "@/lib/use-list-nav";
import { useAuth } from "@/components/providers/providers";
import { cn } from "@/lib/utils";

interface Hit { type: string; id: string; title: string; subtitle?: string; link: string }
interface SearchResult { query: string; direct?: Hit; groups: { type: string; label: string; hits: Hit[] }[] }
interface Row { key: string; group: string; title: string; subtitle?: string; link: string; icon?: React.ComponentType<{ className?: string }> }

function useDebounced<T>(v: T, ms = 200) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

/** Ctrl/⌘ K or the top bar: jump to any page, or search people, departments and asset transactions. */
export function CommandPalette() {
  const router = useRouter();
  const { canAny, can } = useAuth();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const q = useDebounced(text.trim());

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  useEffect(() => { if (!open) setText(""); }, [open]);

  const search = useQuery({
    queryKey: ["search", q],
    queryFn: () => api.get<SearchResult>("/reporting/search", { q }),
    enabled: open && q.length >= 2 && can("reporting.report.view"),
    staleTime: 10_000,
  });

  const rows = useMemo<Row[]>(() => {
    const needle = text.trim().toLowerCase();
    const pages: Row[] = ALL_NAV_ITEMS.filter((i) => !i.perm || canAny(...i.perm))
      .filter((i) => !needle || i.label.toLowerCase().includes(needle))
      .map((i) => ({ key: `p-${i.href}`, group: "Go to", title: i.label, link: i.href, icon: i.icon }));
    const found: Row[] = (q.length >= 2 ? search.data?.groups ?? [] : []).flatMap((g) => g.hits.map((h) => ({ key: `${h.type}-${h.id}`, group: g.label, title: h.title, subtitle: h.subtitle, link: h.link })));
    return [...found, ...pages];
  }, [text, q, search.data, canAny]);

  const go = (r: Row) => { setOpen(false); router.push(r.link); };
  const nav = useListNav(rows, go);

  // a scanned code or exact reference jumps straight to the record
  useEffect(() => {
    if (open && search.data?.direct) { setOpen(false); router.push(search.data.direct.link); }
  }, [search.data, open, router]);

  let lastGroup = "";
  return (
    <>
      <Button variant="outline" className="h-10 w-full max-w-sm justify-start gap-2 bg-card text-muted-foreground" onClick={() => setOpen(true)} aria-label="Search (Ctrl K)">
        <Search className="size-4" />
        <span className="flex-1 text-left text-sm">Search or jump to…</span>
        <kbd className="hidden rounded border bg-muted px-1.5 text-[11px] font-medium sm:inline">Ctrl K</kbd>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent showCloseButton={false} className="top-[12%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl">
          <DialogTitle className="sr-only">Search</DialogTitle>
          <DialogDescription className="sr-only">Search people, departments, asset transactions and pages</DialogDescription>
          <div className="flex items-center gap-2 border-b px-4">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <input
              ref={inputRef}
              autoFocus
              role="combobox"
              aria-expanded
              aria-controls="palette-list"
              aria-label="Search"
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={nav.onKeyDown}
              placeholder="Type a name, reference number, asset code or page…"
              className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <ul id="palette-list" role="listbox" className="max-h-[60vh] overflow-y-auto p-2">
            {rows.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted-foreground">{q.length >= 2 && search.isFetching ? "Searching…" : "Nothing found."}</li>}
            {rows.map((r, i) => {
              const header = r.group !== lastGroup ? r.group : null;
              lastGroup = r.group;
              return (
                <li key={r.key} role="presentation">
                  {header && <p className="px-2 pb-1 pt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground first:pt-1">{header}</p>}
                  <div
                    role="option"
                    aria-selected={i === nav.active}
                    onMouseEnter={() => nav.setActive(i)}
                    onClick={() => go(r)}
                    className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-sm", i === nav.active && "bg-accent text-accent-foreground")}
                  >
                    {r.icon && <r.icon className="size-4 shrink-0 text-muted-foreground" />}
                    <span className="min-w-0 flex-1"><span className="block truncate">{r.title}</span>{r.subtitle && <span className="block truncate text-xs text-muted-foreground">{r.subtitle}</span>}</span>
                    {i === nav.active && <CornerDownLeft className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />}
                  </div>
                </li>
              );
            })}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
