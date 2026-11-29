import { useEffect, useEffectEvent, useState } from "react";
import type { QueryState } from "@/lib/types";

const PARAM = "s";
type Saved = Partial<Pick<QueryState, "filters" | "search" | "columns" | "sort" | "as_at" | "page" | "page_size">>;

function read(): Saved | null {
  try {
    const raw = new URLSearchParams(window.location.search).get(PARAM);
    const v = raw ? (JSON.parse(raw) as Saved) : null;
    return v && typeof v === "object" && (v.filters === undefined || Array.isArray(v.filters)) ? v : null;
  } catch {
    return null; // a hand-edited or cut-off link just opens the plain list
  }
}

/**
 * Keeps a list's filters, search, columns, sort and page in the address bar, so reload, Back and a
 * shared link show the same thing. `ready` is false until the address has been read.
 */
export function useListUrl(enabled: boolean, state: QueryState, pageSize: number, restore: (saved: Saved) => void): boolean {
  const [ready, setReady] = useState(!enabled);
  const onSaved = useEffectEvent(restore);

  useEffect(() => {
    if (!enabled) return;
    const saved = read();
    if (saved) onSaved(saved);
    setReady(true);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !ready) return;
    const { filters, search, columns, sort, as_at, page, page_size } = state;
    const url = new URL(window.location.href);
    const plain = !filters.length && !search && !columns && !sort && !as_at && page === 1 && page_size === pageSize;
    // links such as dashboard drill-downs carry `f.<column>` filters: once changed, `s` has to win over them
    const preset = [...url.searchParams.keys()].some((k) => k.startsWith("f."));
    if (plain && !preset) url.searchParams.delete(PARAM);
    else url.searchParams.set(PARAM, JSON.stringify({ filters, search, columns, sort, as_at, page, page_size }));
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  }, [enabled, ready, state, pageSize]);

  return ready;
}
