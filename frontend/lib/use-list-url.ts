import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { QueryState } from "@/lib/types";

const PARAM = "s";
export type SavedList = Partial<Pick<QueryState, "filters" | "search" | "columns" | "sort" | "as_at" | "page" | "page_size">>;

const current = () => new URLSearchParams(window.location.search).get(PARAM);

function parse(raw: string | null): SavedList | null {
  try {
    const v = raw ? (JSON.parse(raw) as SavedList) : null;
    return v && typeof v === "object" && (v.filters === undefined || Array.isArray(v.filters)) ? v : null;
  } catch {
    return null; // a hand-edited or cut-off link just opens the plain list
  }
}

/**
 * Keeps a list's filters, search, columns, sort and page in the address bar, so reload, Back and a
 * shared link show the same thing. `restore` is given what the address holds when the list opens, and
 * again whenever something else changes it (a menu link to the same report, Back); null means the
 * plain list. `ready` is false until the address has been read.
 *
 * Needs a Suspense boundary above it (it follows `useSearchParams`).
 */
export function useListUrl(enabled: boolean, state: QueryState, pageSize: number, restore: (saved: SavedList | null) => void): boolean {
  const [ready, setReady] = useState(!enabled);
  const onAddress = useEffectEvent(restore);
  const params = useSearchParams();
  /** The `s` this list last read or wrote: anything else in the address came from outside. */
  const known = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const raw = current(); // the address itself, which is never behind what we last wrote
    if (!ready) {
      known.current = raw;
      const saved = parse(raw);
      if (saved) onAddress(saved);
      setReady(true);
    } else if (raw !== known.current) {
      known.current = raw;
      onAddress(parse(raw));
    }
  }, [enabled, ready, params]);

  useEffect(() => {
    if (!enabled || !ready) return;
    const { filters, search, columns, sort, as_at, page, page_size } = state;
    const url = new URL(window.location.href);
    const plain = !filters.length && !search && !columns && !sort && !as_at && page === 1 && page_size === pageSize;
    // links such as dashboard drill-downs carry `f.<column>` filters: once changed, `s` has to win over them
    const preset = [...url.searchParams.keys()].some((k) => k.startsWith("f."));
    if (plain && !preset) url.searchParams.delete(PARAM);
    else url.searchParams.set(PARAM, JSON.stringify({ filters, search, columns, sort, as_at, page, page_size }));
    known.current = url.searchParams.get(PARAM);
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
    // only a change of the list writes; a change of the address is read by the effect above
  }, [enabled, ready, state, pageSize]);

  return ready;
}
