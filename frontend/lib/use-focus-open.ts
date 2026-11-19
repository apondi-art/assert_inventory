"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * Accordion helper: when an item opens, bring it into view without making the user scroll.
 * Short items are centred in the window; tall ones are lined up under the top bar so their header stays visible.
 * Runs after layout settles (the previously open item collapsing moves things).
 */
export function useFocusOpen(openKey: string | null, ready = true) {
  const refs = useRef(new Map<string, HTMLElement>());
  const register = useCallback((key: string) => (el: HTMLElement | null) => {
    if (el) refs.current.set(key, el);
    else refs.current.delete(key);
  }, []);
  useEffect(() => {
    if (!openKey || !ready) return;
    const el = refs.current.get(openKey);
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const rect = el.getBoundingClientRect();
        const usable = window.innerHeight - 56; // sticky top bar
        el.scrollIntoView({ block: rect.height < usable * 0.92 ? "center" : "start", behavior: reduce ? "auto" : "smooth" });
      });
    });
    return () => { cancelAnimationFrame(raf1); cancelAnimationFrame(raf2); };
  }, [openKey, ready]);
  return register;
}
