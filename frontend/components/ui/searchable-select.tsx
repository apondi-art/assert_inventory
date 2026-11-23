"use client";

import { Check, Search, X } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { useListNav } from "@/lib/use-list-nav";
import { cn } from "@/lib/utils";
import type { Option } from "@/components/ui/simple-select";

/**
 * A search box that is also the list: click or focus it and every option is listed; type to narrow them.
 * One field, no second search inside a dropdown.
 */
export function SearchableSelect({
  value, onChange, options, placeholder = "Search…", className, id, clearable, "aria-label": ariaLabel,
  onSearchChange, loading, emptyText,
}: {
  value: string | null | undefined;
  onChange: (v: string) => void;
  options: Option[];
  placeholder?: string;
  className?: string;
  id?: string;
  /** Show an × to reset to the first option (usually "All …"). */
  clearable?: boolean;
  "aria-label"?: string;
  /**
   * Server-side search: called with the typed text. When set, options are
   * shown as given (the caller filters them) instead of being filtered here.
   */
  onSearchChange?: (text: string) => void;
  /** Show a loading row while the caller fetches options. */
  loading?: boolean;
  /** Message when there are no options and nothing has been typed. */
  emptyText?: string;
  /** kept for backwards compatibility with earlier callers */
  searchPlaceholder?: string;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const current = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    if (onSearchChange) return options;
    const q = text.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, text, onSearchChange]);
  const setSearch = (t: string) => { setText(t); onSearchChange?.(t); };
  const pick = (o: Option) => { onChange(o.value); setOpen(false); setSearch(""); inputRef.current?.blur(); };
  const nav = useListNav(filtered, pick, () => { setOpen(false); inputRef.current?.blur(); });
  const showClear = clearable && value && value !== options[0]?.value;

  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input
        ref={inputRef}
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label={ariaLabel ?? placeholder}
        aria-activedescendant={open && filtered[nav.active] ? `${listId}-${nav.active}` : undefined}
        autoComplete="off"
        placeholder={current?.label ?? placeholder}
        value={open ? text : current?.label ?? ""}
        onFocus={() => { setOpen(true); setSearch(""); }}
        onBlur={() => setOpen(false)}
        onChange={(e) => { setSearch(e.target.value); setOpen(true); }}
        onKeyDown={nav.onKeyDown}
        className={cn("h-10 w-full rounded-lg border border-input bg-card pl-9 pr-9 text-sm outline-none transition-colors placeholder:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50", open && "placeholder:text-muted-foreground")}
      />
      {showClear && !open && (
        <button type="button" aria-label="Clear" onMouseDown={(e) => e.preventDefault()} onClick={() => onChange(options[0]!.value)} className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground">
          <X className="size-4" />
        </button>
      )}
      {open && (
        <ul id={listId} role="listbox" className="absolute left-0 right-0 top-full z-50 mt-1 max-h-72 overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg">
          {loading && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Searching…</li>}
          {!loading && filtered.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-muted-foreground">
              {text ? <>Nothing matches “{text}”.</> : emptyText ?? "Nothing to choose from."}
            </li>
          )}
          {filtered.map((o, i) => (
            <li
              key={o.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={o.value === value}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(o)}
              onMouseEnter={() => nav.setActive(i)}
              className={cn("flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm", i === nav.active && "bg-accent text-accent-foreground")}
            >
              <Check className={cn("size-4 shrink-0", o.value === value ? "opacity-100" : "opacity-0")} aria-hidden />
              <span className="min-w-0 flex-1">{o.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
