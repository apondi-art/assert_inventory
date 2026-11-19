"use client";

import { useCallback, useEffect, useState } from "react";

/** Arrow-key / Enter / Escape handling for a list under a text box (combobox pattern). */
export function useListNav<T>(items: T[], onPick: (item: T) => void, onEscape?: () => void) {
  const [active, setActive] = useState(0);
  useEffect(() => { setActive(0); }, [items.length]);
  const onKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Enter") { const it = items[active]; if (it !== undefined) { e.preventDefault(); onPick(it); } }
    else if (e.key === "Escape") { onEscape?.(); }
  }, [items, active, onPick, onEscape]);
  return { active, setActive, onKeyDown };
}
