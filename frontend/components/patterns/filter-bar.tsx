"use client";

import { ChevronDown, Filter, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { PeriodPicker, PeriodRangePicker, periodLabel, type PeriodRangeValue } from "@/components/patterns/period-picker";
import { api, errorMessage } from "@/lib/api";
import { ASSET_CLASS_LABEL } from "@/lib/asset-classes";
import { formatDate, formatNumber, humanize } from "@/lib/format";
import type { DatasetColumn, DatasetDef, QueryFilter, QueryState } from "@/lib/types";
import { cn } from "@/lib/utils";

/** How a stored value reads on screen. */
export function valueLabel(col: DatasetColumn, value: unknown): string {
  const v = String(value);
  if (col.key === "class_code" && ASSET_CLASS_LABEL[v]) return ASSET_CLASS_LABEL[v];
  if (col.type === "boolean") return v === "true" ? "Yes" : "No";
  if (col.type === "enum") return humanize(v);
  return v;
}

const asList = (v: unknown) => (Array.isArray(v) ? v : [v]);
const day = (v: unknown) => formatDate(String(v));
// the server has no inclusive "from" or "until", so an open-ended range runs to one of these
const FIRST_DAY = "0001-01-01";
const LAST_DAY = "9999-12-31";
const isDate = (col: DatasetColumn) => col.type === "date" || col.type === "datetime";

/** The words after the column name on a filter button, e.g. "Health" or "2 selected". */
export function filterSummary(col: DatasetColumn, filters: QueryFilter[]): string {
  if (filters.length > 1) return `${filters.length} conditions`;
  const f = filters[0]!;
  const v = f.value;
  switch (f.op) {
    case "empty": return "blank";
    case "not_empty": return "not blank";
    case "in": case "eq": { const l = asList(v); return l.length === 1 ? valueLabel(col, l[0]) : `${l.length} selected`; }
    case "not_in": case "ne": { const l = asList(v); return `not ${l.length === 1 ? valueLabel(col, l[0]) : `${l.length} values`}`; }
    case "contains": return `contains “${String(v)}”`;
    case "starts_with": return `starts with “${String(v)}”`;
    case "preset": return periodLabel(String(v));
    case "period_range": { const r = v as PeriodRangeValue; return `${r.fromLabel} – ${r.toLabel}`; }
    case "on": return day(v);
    case "before": return `before ${day(v)}`;
    case "after": return `after ${day(v)}`;
    case "between": {
      const [a, b] = asList(v);
      if (!isDate(col)) return `${formatNumber(String(a))} – ${formatNumber(String(b))}`;
      if (b === LAST_DAY) return `from ${day(a)}`;
      if (a === FIRST_DAY) return `up to ${day(b)}`;
      return `${day(a)} – ${day(b)}`;
    }
    case "<": case "<=": return `up to ${formatNumber(String(v))}`;
    case ">": case ">=": return `from ${formatNumber(String(v))}`;
    default: return String(v ?? "");
  }
}

interface EditorProps {
  dataset: string;
  column: DatasetColumn;
  /** The filters on this column. */
  current: QueryFilter[];
  /** Everything the list is narrowed by, so counts match what is on screen. */
  query: QueryState;
  /** Replace this column's filter (null removes it). `done` closes the panel. */
  set: (f: Omit<QueryFilter, "field"> | null, done?: boolean) => void;
}

function Choices({ dataset, column, current, query, set }: EditorProps) {
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => { const t = setTimeout(() => setSearch(text.trim()), 250); return () => clearTimeout(t); }, [text]);
  // coded values (enum, class) are few and shown under other words, so they are matched here instead of on the server
  const coded = column.type === "enum" || column.type === "boolean" || column.key === "class_code";
  const body = {
    column: column.key,
    search: coded ? undefined : search || undefined,
    limit: coded ? 200 : 50,
    query: { filters: query.filters, search: query.search, as_at: query.as_at },
  };
  const q = useQuery({
    queryKey: ["filter-options", dataset, body],
    queryFn: () => api.post<{ options: { value: string; count: number }[]; more: boolean }>(`/reporting/datasets/${dataset}/options`, body),
    placeholderData: (p) => p,
  });
  const single = column.type === "boolean";
  const only = current.length === 1 ? current[0] : undefined;
  const excluding = !!only && ["not_in", "ne"].includes(only.op);
  // "is not" can be picked before any value is ticked, so it is remembered here too
  const [exclude, setExclude] = useState(excluding);
  const picked: string[] = only && ["in", "eq", "not_in", "ne"].includes(only.op) ? asList(only.value).map(String) : [];
  const found = q.data?.options ?? [];
  // ticked values stay visible even when the other filters leave them with no records
  const missing = picked.filter((p) => !found.some((o) => o.value === p)).map((value) => ({ value, count: 0 }));
  const shown = [...missing, ...found].filter((o) => !coded || !text || valueLabel(column, o.value).toLowerCase().includes(text.trim().toLowerCase()));

  const toggle = (value: string, on: boolean) => {
    if (single) return set(on ? { op: "eq", value: value === "true" } : null);
    const next = on ? [...picked, value] : picked.filter((p) => p !== value);
    set(next.length ? { op: exclude ? "not_in" : "in", value: next } : null);
  };
  const choose = (not: boolean) => {
    setExclude(not);
    if (picked.length) set({ op: not ? "not_in" : "in", value: picked });
  };

  return (
    <>
      {!single && column.ops.includes("not_in") && (
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={`Show or leave out the ticked ${column.label} values`}>
          {[false, true].map((not) => (
            <Button key={String(not)} type="button" variant={exclude === not ? "default" : "outline"} aria-pressed={exclude === not} className="h-9" onClick={() => choose(not)}>
              {not ? "Is not" : "Is"}
            </Button>
          ))}
        </div>
      )}
      {!single && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label={`Search ${column.label}`} placeholder="Search…" value={text} onChange={(e) => setText(e.target.value)} className="h-10 pl-8" />
        </div>
      )}
      <ul className="max-h-64 overflow-y-auto" aria-label={`${column.label} values`}>
        {shown.map((o) => (
          <li key={o.value}>
            <label className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-1.5 hover:bg-muted">
              <Checkbox checked={picked.includes(o.value)} onCheckedChange={(c) => toggle(o.value, !!c)} />
              <span className="min-w-0 flex-1 break-words py-1">{valueLabel(column, o.value)}</span>
              <span className="tabular text-xs text-muted-foreground">{o.count.toLocaleString("en-KE")}</span>
            </label>
          </li>
        ))}
      </ul>
      {q.isLoading && <p className="px-1.5 py-2 text-muted-foreground">Loading…</p>}
      {q.error && <p role="alert" className="px-1.5 text-destructive">{errorMessage(q.error)}</p>}
      {q.data && shown.length === 0 && <p className="px-1.5 py-2 text-muted-foreground">No matching values.</p>}
      {q.data?.more && <p className="px-1.5 text-xs text-muted-foreground">Only the first {found.length} are listed. Type to find others.</p>}
      <BlankToggle column={column} current={current} set={set} />
    </>
  );
}

function Dates({ column, current, set }: EditorProps) {
  const only = current.length === 1 ? current[0] : undefined;
  const [a, b] = only?.op === "between" ? asList(only.value).map(String) : ["", ""];
  const [from, setFrom] = useState(a === FIRST_DAY ? "" : a!);
  const [to, setTo] = useState(b === LAST_DAY ? "" : b!);
  const preset = only?.op === "preset" ? String(only.value) : "";
  const apply = () => {
    if (from && to) set({ op: "between", value: from <= to ? [from, to] : [to, from] }, true);
    // "from" and "to" include the chosen day; the server's after/before do not
    else if (from) set({ op: "between", value: [from, LAST_DAY] }, true);
    else if (to) set({ op: "between", value: [FIRST_DAY, to] }, true);
  };
  return (
    <>
      <div className="grid grid-cols-2 gap-1.5">
        {["this_month", "last_month", "this_quarter", "last_quarter", "this_fy", "last_fy"].map((p) => (
          <Button key={p} type="button" variant={preset === p ? "default" : "outline"} aria-pressed={preset === p} className="h-10 whitespace-normal text-center leading-tight" onClick={() => set({ op: "preset", value: p }, true)}>{periodLabel(p)}</Button>
        ))}
      </div>
      <form className="grid gap-2 border-t pt-2.5" onSubmit={(e) => { e.preventDefault(); apply(); }}>
        <div className="grid grid-cols-2 gap-2">
          <label className="grid gap-1 text-xs text-muted-foreground">From<Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-10 text-sm text-foreground" /></label>
          <label className="grid gap-1 text-xs text-muted-foreground">To<Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-10 text-sm text-foreground" /></label>
        </div>
        <Button type="submit" className="h-10" disabled={!from && !to}>Apply dates</Button>
      </form>
      <details className="border-t pt-2">
        <summary className="flex min-h-8 cursor-pointer items-center font-medium">Another year, quarter or period</summary>
        <div className="grid gap-3 pt-2">
          <PeriodPicker value={preset} onChange={(v) => v && set({ op: "preset", value: v })} />
          <PeriodRangePicker value={only?.op === "period_range" ? (only.value as PeriodRangeValue) : null} onChange={(v) => set({ op: "period_range", value: v })} />
        </div>
      </details>
      <BlankToggle column={column} current={current} set={set} />
    </>
  );
}

function Range({ column, current, set }: EditorProps) {
  const only = current.length === 1 ? current[0] : undefined;
  // an exact value (from an older saved view) is the same as a range from it to itself
  const [min, setMin] = useState(only?.op === "between" ? String(asList(only.value)[0]) : only && [">=", ">", "eq"].includes(only.op) ? String(only.value) : "");
  const [max, setMax] = useState(only?.op === "between" ? String(asList(only.value)[1]) : only && ["<=", "<", "eq"].includes(only.op) ? String(only.value) : "");
  const apply = () => {
    const a = min === "" ? null : Number(min);
    const b = max === "" ? null : Number(max);
    if (a !== null && b !== null) set({ op: "between", value: [Math.min(a, b), Math.max(a, b)] }, true);
    else if (a !== null) set({ op: ">=", value: a }, true);
    else if (b !== null) set({ op: "<=", value: b }, true);
  };
  return (
    <>
      <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); apply(); }}>
        <div className="grid grid-cols-2 gap-2">
          <label className="grid gap-1 text-xs text-muted-foreground">From<Input type="number" inputMode="decimal" step="any" value={min} onChange={(e) => setMin(e.target.value)} className="h-10 text-sm text-foreground" /></label>
          <label className="grid gap-1 text-xs text-muted-foreground">To<Input type="number" inputMode="decimal" step="any" value={max} onChange={(e) => setMax(e.target.value)} className="h-10 text-sm text-foreground" /></label>
        </div>
        <Button type="submit" className="h-10" disabled={min === "" && max === ""}>Apply</Button>
      </form>
      <BlankToggle column={column} current={current} set={set} />
    </>
  );
}

function Typed({ column, current, set }: EditorProps) {
  const only = current.length === 1 && ["contains", "starts_with"].includes(current[0]!.op) ? current[0] : undefined;
  const [text, setText] = useState(only ? String(only.value) : "");
  const [fromStart, setFromStart] = useState(only?.op === "starts_with");
  return (
    <>
      <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) set({ op: fromStart ? "starts_with" : "contains", value: text.trim() }, true); }}>
        <Input aria-label={`${column.label} contains`} placeholder="Type part of it…" value={text} onChange={(e) => setText(e.target.value)} className="h-10" />
        {column.ops.includes("starts_with") && (
          <label className="flex min-h-9 cursor-pointer items-center gap-2.5"><Checkbox checked={fromStart} onCheckedChange={(c) => setFromStart(!!c)} /> Only at the start</label>
        )}
        <Button type="submit" className="h-10" disabled={!text.trim()}>Apply</Button>
      </form>
      <BlankToggle column={column} current={current} set={set} />
    </>
  );
}

function BlankToggle({ column, current, set }: Pick<EditorProps, "column" | "current" | "set">) {
  const op = current.length === 1 ? current[0]!.op : "";
  const rows = [["empty", "Only where it is blank"], ["not_empty", "Only where it is not blank"]].filter(([key]) => column.ops.includes(key!));
  if (!rows.length) return null;
  return (
    <div className="border-t pt-1.5">
      {rows.map(([key, label]) => (
        <label key={key} className="flex min-h-9 cursor-pointer items-center gap-2.5">
          <Checkbox checked={op === key} onCheckedChange={(c) => set(c ? { op: key! } : null, true)} /> {label}
        </label>
      ))}
    </div>
  );
}

const EDITORS = { choices: Choices, date: Dates, range: Range, text: Typed } as const;

function Editor(props: EditorProps) {
  const kind = props.column.filterKind;
  if (kind === "none") return null;
  const E = EDITORS[kind];
  return <E {...props} />;
}

interface FilterBarProps {
  def: DatasetDef;
  query: QueryState;
  onChange: (filters: QueryFilter[]) => void;
  onClear: () => void;
  canClear: boolean;
}

/** Replace one column's filter, keeping its place; null drops every condition on the column. */
function withField(filters: QueryFilter[], field: string, f: Omit<QueryFilter, "field"> | null): QueryFilter[] {
  const at = filters.findIndex((x) => x.field === field);
  const rest = filters.filter((x) => x.field !== field);
  if (f) rest.splice(at < 0 ? rest.length : at, 0, { field, ...f });
  return rest;
}

/**
 * Phones: one "Filters" button opening a bottom sheet, with every filter as a row that unfolds in place.
 * Changes apply at once, like on the wider screens.
 */
export function FilterSheet({ def, query, onChange, onClear, canClear, total, className }: FilterBarProps & { total?: number; className?: string }) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const filterable = def.columns.filter((c) => c.filterKind !== "none");
  const first = [...new Set([...def.mainFilters, ...query.filters.map((f) => f.field)])];
  const main = first.map((k) => filterable.find((c) => c.key === k)).filter((c): c is DatasetColumn => !!c);
  const others = filterable.filter((c) => !first.includes(c.key));
  const [showOthers, setShowOthers] = useState(false);
  const count = new Set(query.filters.map((f) => f.field)).size;

  const row = (col: DatasetColumn) => {
    const current = query.filters.filter((f) => f.field === col.key);
    const isOpen = expanded === col.key;
    return (
      <li key={col.key} className="border-b">
        <button type="button" aria-expanded={isOpen} onClick={() => setExpanded(isOpen ? null : col.key)} className="flex min-h-12 w-full items-center gap-3 py-2 text-left">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-medium">{col.label}</span>
            {current.length > 0 && <span className="block truncate text-primary">{filterSummary(col, current)}</span>}
          </span>
          <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} aria-hidden />
        </button>
        {isOpen && (
          <div className="grid gap-2.5 pb-3">
            <Editor dataset={def.key} column={col} current={current} query={query} set={(f, done) => { onChange(withField(query.filters, col.key, f)); if (done) setExpanded(null); }} />
            {current.length > 0 && <Button variant="ghost" className="h-11 text-primary" onClick={() => onChange(withField(query.filters, col.key, null))}>Clear {col.label}</Button>}
          </div>
        )}
      </li>
    );
  };

  return (
    <Sheet open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setExpanded(null); setShowOthers(false); } }}>
      <SheetTrigger render={
        <Button variant="outline" className={cn("h-11 gap-1.5 bg-card", count > 0 && "border-primary bg-accent text-accent-foreground", className)}>
          <Filter className="size-4" aria-hidden /> Filters{count > 0 && ` (${count})`}
        </Button>
      } />
      <SheetContent side="bottom" className="max-h-[85dvh] gap-0 rounded-t-2xl">
        <div className="flex items-center gap-2 border-b py-2 pl-4 pr-14">
          <SheetTitle className="flex-1 text-lg">Filters</SheetTitle>
          {canClear && <Button variant="ghost" className="h-10 text-primary" onClick={() => { setExpanded(null); onClear(); }}>Clear all</Button>}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4">
          <ul>
            {main.map(row)}
            {showOthers && others.map(row)}
          </ul>
          {!showOthers && others.length > 0 && <Button variant="ghost" className="my-1 h-11 w-full text-primary" onClick={() => setShowOthers(true)}><Plus className="size-4" aria-hidden /> More filters</Button>}
        </div>
        <div className="border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Button className="h-12 w-full text-base" onClick={() => setOpen(false)}>{total === undefined ? "Show results" : `Show ${total.toLocaleString("en-KE")} result${total === 1 ? "" : "s"}`}</Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Wider screens: one button per filter: the report's main ones, whatever else is in use, and "More filters" for the rest. */
export function FilterBar({ def, query, onChange, onClear, canClear }: FilterBarProps) {
  const [open, setOpen] = useState<string | null>(null);
  const [added, setAdded] = useState<string[]>([]);
  const [moreText, setMoreText] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const columns = new Map(def.columns.map((c) => [c.key, c]));
  const keys = [...new Set([...def.mainFilters, ...query.filters.map((f) => f.field), ...added])].filter((k) => columns.has(k));
  const others = def.columns.filter((c) => c.filterKind !== "none" && !keys.includes(c.key) && c.label.toLowerCase().includes(moreText.toLowerCase()));

  const setField = (field: string, f: Omit<QueryFilter, "field"> | null) => onChange(withField(query.filters, field, f));

  return (
    <div className="hidden flex-wrap items-center gap-2 md:flex" role="group" aria-label="Filters">
      {keys.map((key) => {
        const col = columns.get(key)!;
        const current = query.filters.filter((f) => f.field === key);
        const active = current.length > 0;
        return (
          <Popover key={key} open={open === key} onOpenChange={(o) => setOpen(o ? key : null)}>
            <PopoverTrigger render={
              <Button variant="outline" className={cn("h-10 max-w-full gap-1.5 rounded-full bg-card px-3.5", active && "border-primary bg-accent text-accent-foreground")}>
                <span className="truncate">{col.label}{active && <>: <span className="font-semibold">{filterSummary(col, current)}</span></>}</span>
                <ChevronDown className="size-4 opacity-60" aria-hidden />
              </Button>
            } />
            <PopoverContent align="start" aria-label={`Filter by ${col.label}`} className="max-h-[min(32rem,var(--available-height))] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto">
              <Editor dataset={def.key} column={col} current={current} query={query} set={(f, done) => { setField(key, f); if (done) setOpen(null); }} />
              {active && <Button variant="ghost" className="h-9 text-primary" onClick={() => { setField(key, null); setOpen(null); }}>Clear {col.label}</Button>}
            </PopoverContent>
          </Popover>
        );
      })}
      {def.columns.some((c) => c.filterKind !== "none" && !keys.includes(c.key)) && (
        <Popover open={moreOpen} onOpenChange={(o) => { setMoreOpen(o); setMoreText(""); }}>
          <PopoverTrigger render={<Button variant="outline" className="h-10 gap-1.5 rounded-full border-dashed bg-card px-3.5"><Plus className="size-4" aria-hidden /> More filters</Button>} />
          <PopoverContent align="start" aria-label="More filters" className="w-64 max-w-[calc(100vw-1.5rem)]">
            <Input aria-label="Find a filter" placeholder="Find a filter…" value={moreText} onChange={(e) => setMoreText(e.target.value)} className="h-10" />
            <ul className="max-h-64 overflow-y-auto">
              {others.map((c) => (
                <li key={c.key}>
                  <button type="button" className="flex min-h-10 w-full items-center rounded-md px-2 text-left hover:bg-muted" onClick={() => { setAdded((a) => [...a, c.key]); setMoreOpen(false); setOpen(c.key); }}>{c.label}</button>
                </li>
              ))}
            </ul>
            {others.length === 0 && <p className="px-2 py-1 text-muted-foreground">No other filter matches.</p>}
          </PopoverContent>
        </Popover>
      )}
      {canClear && <Button variant="ghost" className="h-10 text-primary" onClick={() => { setAdded([]); setOpen(null); onClear(); }}>Clear all</Button>}
    </div>
  );
}
