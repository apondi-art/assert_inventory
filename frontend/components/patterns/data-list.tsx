"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, BookmarkPlus, Columns3, Download, Filter, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/patterns/empty-state";
import { PeriodPicker, PeriodRangePicker, periodLabel, type PeriodRangeValue } from "@/components/patterns/period-picker";
import { StatusBadge } from "@/components/patterns/status-badge";
import { ApiError, api, downloadFrom, errorMessage, request } from "@/lib/api";
import { formatDate, formatDateTime, formatMoney, formatNumber, humanize } from "@/lib/format";
import type { DatasetColumn, DatasetDef, QueryFilter, QueryResult, QueryState } from "@/lib/types";
import { useAuth } from "@/components/providers/providers";
import { cn } from "@/lib/utils";

const OP_LABELS: Record<string, string> = {
  eq: "is", ne: "is not", contains: "contains", starts_with: "starts with", in: "is any of", not_in: "is none of", empty: "is empty", not_empty: "is not empty",
  "<": "less than", "<=": "at most", ">": "more than", ">=": "at least", between: "between", on: "on", before: "before", after: "after",
  preset: "in a period (month, quarter, year)", period_range: "between periods",
};
function describe(f: QueryFilter, col?: DatasetColumn) {
  let v: string;
  if (f.op === "period_range") {
    const pr = f.value as PeriodRangeValue | undefined;
    v = pr ? `${pr.fromLabel} – ${pr.toLabel}` : "";
  } else if (Array.isArray(f.value)) {
    v = (f.value as unknown[]).join(" – ");
  } else if (f.op === "preset") {
    v = periodLabel(String(f.value));
  } else {
    v = String(f.value ?? "");
  }
  return `${col?.label ?? f.field} ${OP_LABELS[f.op] ?? f.op}${["empty", "not_empty"].includes(f.op) ? "" : ` ${v}`}`;
}

export function renderCell(col: { key: string; type: string }, v: unknown): React.ReactNode {
  if (v === null || v === undefined || v === "") return <span className="text-muted-foreground">—</span>;
  switch (col.type) {
    case "money": return <span className="tabular">{formatMoney(v as string)}</span>;
    case "number": return <span className="tabular">{formatNumber(v as string)}</span>;
    case "date": return formatDate(v as string);
    case "datetime": return formatDateTime(v as string);
    case "boolean": return v ? "Yes" : "No";
    case "enum": return col.key === "status" || col.key === "state" ? <StatusBadge status={String(v)} /> : humanize(String(v));
    default: return String(v);
  }
}

function FilterEditor({ columns, onAdd }: { columns: DatasetColumn[]; onAdd: (f: QueryFilter) => void }) {
  const cols = columns.filter((c) => c.filterable && c.ops.length);
  const [field, setField] = useState(cols[0]?.key ?? "");
  const col = cols.find((c) => c.key === field);
  const [op, setOp] = useState(col?.ops[0] ?? "eq");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [many, setMany] = useState<string[]>([]);
  const [periodRange, setPeriodRange] = useState<PeriodRangeValue | null>(null);
  useEffect(() => { setOp(col?.ops[0] ?? "eq"); setA(""); setB(""); setMany([]); setPeriodRange(null); }, [field]);
  if (!col) return null;
  const needsValue = !["empty", "not_empty"].includes(op);
  const isDate = col.type === "date" || col.type === "datetime";
  const valid = !needsValue || (op === "period_range" ? !!periodRange?.fromDate && !!periodRange?.toDate : op === "between" ? !!a && !!b : op === "in" || op === "not_in" ? (col.type === "enum" ? many.length > 0 : !!a) : !!a || col.type === "boolean");
  function add() {
    let value: unknown = a;
    if (op === "period_range") value = periodRange;
    else if (op === "between") value = [a, b];
    else if (op === "in" || op === "not_in") value = col!.type === "enum" ? many : a.split(",").map((s) => s.trim()).filter(Boolean);
    else if (col!.type === "boolean") value = a === "true";
    else if (col!.type === "number" || col!.type === "money") value = Number(a);
    onAdd({ field, op, ...(needsValue ? { value } : {}) });
  }
  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <Label>Column</Label>
        <SimpleSelect value={field} onChange={setField} options={cols.map((c) => ({ value: c.key, label: c.label }))} />
      </div>
      <div className="grid gap-1.5">
        <Label>Condition</Label>
        <SimpleSelect value={op} onChange={setOp} options={col.ops.map((o) => ({ value: o, label: OP_LABELS[o] ?? o }))} />
      </div>
      {needsValue && (
        <div className="grid gap-1.5">
          {op !== "preset" && op !== "period_range" && <Label>Value</Label>}
          {op === "period_range" ? (
            <PeriodRangePicker value={periodRange} onChange={setPeriodRange} />
          ) : op === "preset" ? (
            <PeriodPicker value={a} onChange={setA} />
          ) : col.type === "boolean" ? (
            <SimpleSelect value={a} onChange={setA} options={[{ value: "true", label: "Yes" }, { value: "false", label: "No" }]} />
          ) : col.type === "enum" && (op === "in" || op === "not_in") ? (
            <div className="grid max-h-40 gap-1.5 overflow-y-auto rounded-md border p-2">
              {col.enumValues?.map((v) => (
                <label key={v} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={many.includes(v)} onCheckedChange={(c) => setMany((m) => (c ? [...m, v] : m.filter((x) => x !== v)))} /> {humanize(v)}
                </label>
              ))}
            </div>
          ) : col.type === "enum" ? (
            <SimpleSelect value={a} onChange={setA} options={(col.enumValues ?? []).map((v) => ({ value: v, label: humanize(v) }))} />
          ) : op === "between" ? (
            <div className="grid grid-cols-2 gap-2">
              <Input aria-label="From" type={isDate ? "date" : "number"} value={a} onChange={(e) => setA(e.target.value)} />
              <Input aria-label="To" type={isDate ? "date" : "number"} value={b} onChange={(e) => setB(e.target.value)} />
            </div>
          ) : (
            <Input type={isDate ? "date" : col.type === "number" || col.type === "money" ? "number" : "text"} value={a} onChange={(e) => setA(e.target.value)} placeholder={op === "in" ? "Comma-separated" : undefined} />
          )}
        </div>
      )}
      <Button size="sm" disabled={!valid} onClick={add}>Add filter</Button>
    </div>
  );
}

export interface DataListProps {
  dataset: string;
  /** Filters applied on first load (e.g. from a dashboard drill-down). */
  initialFilters?: QueryFilter[];
  rowHref?: (row: Record<string, any>) => string | null;
  actions?: React.ReactNode;
  pageSize?: number;
  /** Hide toolbar parts for embedded use. */
  compact?: boolean;
  emptyTitle?: string;
}

/** One list component for every dataset: search, filters, columns, sort, saved views, totals, export. */
export function DataList({ dataset, initialFilters = [], rowHref, actions, pageSize = 25, compact, emptyTitle = "Nothing here yet" }: DataListProps) {
  const router = useRouter();
  const qc = useQueryClient();
  const { can } = useAuth();
  const def = useQuery({ queryKey: ["dataset", dataset], queryFn: () => api.get<DatasetDef>(`/reporting/datasets/${dataset}`), staleTime: 5 * 60_000 });
  const [state, setState] = useState<QueryState>({ dataset, filters: initialFilters, page: 1, page_size: pageSize });
  const [searchText, setSearchText] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [viewName, setViewName] = useState("");

  useEffect(() => { const t = setTimeout(() => setState((s) => ({ ...s, search: searchText || undefined, page: 1 })), 300); return () => clearTimeout(t); }, [searchText]);

  const d = def.data;
  const cols = state.columns ?? d?.defaultColumns;
  const sort = state.sort ?? d?.defaultSort;
  const query = useMemo(() => ({ ...state, columns: cols, sort }), [state, cols, sort]);
  const result = useQuery({
    queryKey: ["query", query],
    queryFn: ({ signal }) => request<QueryResult>("/reporting/query", { method: "POST", body: query, signal }),
    enabled: !!d,
    placeholderData: (p) => p,
  });
  const views = useQuery({ queryKey: ["views", dataset], queryFn: () => api.get<any[]>("/reporting/views", { dataset }), enabled: can("reporting.view.create") });

  const saveView = useMutation({
    mutationFn: (name: string) => api.post("/reporting/views", { dataset, name, visibility: "personal", definition: { filters: state.filters, columns: cols, sort, search: state.search } }),
    onSuccess: () => { toast.success("View saved"); qc.invalidateQueries({ queryKey: ["views", dataset] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  async function doExport(format: "csv" | "xlsx" | "pdf") {
    const t = toast.loading(`Preparing ${format.toUpperCase()}…`);
    try {
      const res = await request<Response>("/reporting/exports", { method: "POST", body: { query: { ...query, page: 1 }, format }, raw: true });
      if ((res.headers.get("Content-Type") ?? "").includes("application/json")) {
        const j = await res.json();
        toast.success(`Large export started (${j.rows} rows). We'll notify you when it's ready.`, { id: t });
        return;
      }
      const cd = res.headers.get("Content-Disposition") ?? "";
      const name = /filename="?([^";]+)"?/.exec(cd)?.[1] ?? `${dataset}.${format}`;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.success(`${name} downloaded`, { id: t });
    } catch (e) {
      toast.error(errorMessage(e), { id: t });
    }
  }
  void downloadFrom;

  if (def.error) return <EmptyState title="You can't open this list" description={errorMessage(def.error)} />;
  const colDefs = new Map(d?.columns.map((c) => [c.key, c]));
  const shown = (cols ?? []).map((k) => colDefs.get(k)).filter(Boolean) as DatasetColumn[];
  const res = result.data;
  const hasFilters = state.filters.length > 0 || !!state.search;

  const toggleSort = (key: string) =>
    setState((s) => {
      const cur = (s.sort ?? d?.defaultSort)?.[0];
      const dir: "asc" | "desc" = cur?.field === key && cur.dir === "asc" ? "desc" : "asc";
      return { ...s, sort: [{ field: key, dir }], page: 1 };
    });

  return (
    <div className="grid gap-3">
      {!compact && (
        <div className="flex flex-wrap items-center gap-2">
          {d?.searchable && (
            <div className="relative min-w-52 flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input aria-label="Search this list" placeholder="Search…" value={searchText} onChange={(e) => setSearchText(e.target.value)} className="h-9 bg-card pl-8" />
            </div>
          )}
          <Popover open={filterOpen} onOpenChange={setFilterOpen}>
            <PopoverTrigger render={<Button variant="outline" size="sm" className="h-9 gap-1.5 bg-card"><Filter className="size-4" /> Filter{state.filters.length ? ` (${state.filters.length})` : ""}</Button>} />
            <PopoverContent align="start" className="w-80">
              {d && <FilterEditor columns={d.columns} onAdd={(f) => { setState((s) => ({ ...s, filters: [...s.filters, f], page: 1 })); setFilterOpen(false); }} />}
            </PopoverContent>
          </Popover>
          <Popover>
            <PopoverTrigger render={<Button variant="outline" size="sm" className="h-9 gap-1.5 bg-card"><Columns3 className="size-4" /> Columns</Button>} />
            <PopoverContent align="start" className="max-h-80 w-64 overflow-y-auto">
              <div className="grid gap-1.5">
                {d?.columns.map((c) => (
                  <label key={c.key} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={(cols ?? []).includes(c.key)} onCheckedChange={(v) => setState((s) => { const cur = s.columns ?? d.defaultColumns; const next = v ? [...cur, c.key] : cur.filter((k) => k !== c.key); return { ...s, columns: next.length ? next : cur }; })} />
                    {c.label}
                  </label>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          {d?.supportsAsAt && <Input aria-label="As at date" type="date" className="h-9 w-40 bg-card" value={state.as_at ?? ""} onChange={(e) => setState((s) => ({ ...s, as_at: e.target.value || undefined, page: 1 }))} />}
          <div className="ml-auto flex items-center gap-2">
            {can("reporting.view.create") && (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="outline" size="sm" className="h-9 gap-1.5 bg-card"><BookmarkPlus className="size-4" /> Views</Button>} />
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Saved views</DropdownMenuLabel>
                    {views.data?.length === 0 && <p className="px-2 py-1.5 text-sm text-muted-foreground">None yet</p>}
                    {views.data?.map((v) => (
                      <DropdownMenuItem key={v.id} onClick={() => setState({ ...(v.definition as QueryState), dataset, page: 1, page_size: pageSize })}>{v.name}<span className="ml-auto text-xs text-muted-foreground">{v.visibility}</span></DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setSaveOpen(true)}>Save current view…</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {can("reporting.dataset.export") && (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="outline" size="sm" className="h-9 gap-1.5 bg-card"><Download className="size-4" /> Export</Button>} />
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => void doExport("xlsx")}>Excel (.xlsx)</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => void doExport("csv")}>CSV</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => void doExport("pdf")}>PDF</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {actions}
          </div>
        </div>
      )}

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent className="sm:max-w-sm">
          <form onSubmit={(e) => { e.preventDefault(); if (viewName.trim().length >= 2) { saveView.mutate(viewName.trim()); setSaveOpen(false); setViewName(""); } }} className="grid gap-4">
            <DialogHeader><DialogTitle>Save this view</DialogTitle></DialogHeader>
            <div className="grid gap-1.5"><Label htmlFor="view-name">Name</Label><Input id="view-name" autoFocus value={viewName} onChange={(e) => setViewName(e.target.value)} placeholder="e.g. Active staff in Health" /></div>
            <DialogFooter><Button type="button" variant="ghost" onClick={() => setSaveOpen(false)}>Cancel</Button><Button type="submit" disabled={viewName.trim().length < 2}>Save view</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {hasFilters && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Active filters">
          {state.search && (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs text-accent-foreground">Search “{state.search}”
              <button aria-label="Clear search" onClick={() => setSearchText("")}><X className="size-3" /></button></span>
          )}
          {state.filters.map((f, i) => (
            <span key={i} className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs text-accent-foreground">{describe(f, colDefs.get(f.field))}
              <button aria-label={`Remove filter ${describe(f, colDefs.get(f.field))}`} onClick={() => setState((s) => ({ ...s, filters: s.filters.filter((_, j) => j !== i), page: 1 }))}><X className="size-3" /></button></span>
          ))}
          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => { setSearchText(""); setState((s) => ({ ...s, filters: [], search: undefined, page: 1 })); }}>Clear all</Button>
        </div>
      )}

      <div className={cn("overflow-hidden rounded-xl border bg-card transition-opacity", result.isFetching && res && "opacity-70")}>
        {/* Phones: one card per row (title + the key facts) instead of a sideways-scrolling table */}
        <ul className="divide-y md:hidden" aria-label="Results">
          {!res && Array.from({ length: 5 }).map((_, i) => <li key={i} className="p-4"><Skeleton className="mb-2 h-4 w-2/3" /><Skeleton className="h-3 w-1/2" /></li>)}
          {res?.rows.map((row, i) => {
            const href = rowHref ? rowHref(row) : d?.link && row.__pk ? d.link.replace("{id}", String(row.__pk)) : null;
            const [first, ...rest] = shown;
            const body = (
              <>
                <p className="font-medium leading-snug">{first ? renderCell(first, row[first.key]) : null}</p>
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                  {rest.slice(0, 6).map((c) => (
                    <div key={c.key} className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{c.label}</dt>
                      <dd className="truncate">{renderCell(c, row[c.key])}</dd>
                    </div>
                  ))}
                </dl>
              </>
            );
            return <li key={String(row.__pk ?? i)}>{href ? <button type="button" onClick={() => router.push(href)} className="block w-full px-4 py-3.5 text-left active:bg-muted">{body}</button> : <div className="px-4 py-3.5">{body}</div>}</li>;
          })}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/60 hover:bg-muted/60">
                {shown.map((c) => {
                  const active = sort?.[0]?.field === c.key;
                  const numeric = c.type === "money" || c.type === "number";
                  return (
                    <TableHead key={c.key} aria-sort={active ? (sort![0]!.dir === "asc" ? "ascending" : "descending") : "none"} className={cn("whitespace-nowrap", numeric && "text-right")}>
                      {c.sortable ? (
                        <button className={cn("inline-flex items-center gap-1 font-medium hover:text-foreground", numeric && "flex-row-reverse")} onClick={() => toggleSort(c.key)}>
                          {c.label}
                          {active ? (sort![0]!.dir === "asc" ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden />) : <ArrowUpDown className="size-3.5 opacity-40" aria-hidden />}
                        </button>
                      ) : c.label}
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {!res && Array.from({ length: 6 }).map((_, i) => (
                <TableRow key={i}>{shown.map((c) => <TableCell key={c.key}><Skeleton className="h-4 w-3/4" /></TableCell>)}</TableRow>
              ))}
              {res?.rows.map((row, i) => {
                const href = rowHref ? rowHref(row) : d?.link && row.__pk ? d.link.replace("{id}", String(row.__pk)) : null;
                return (
                  <TableRow key={String(row.__pk ?? i)} className={cn(href && "cursor-pointer")} onClick={() => href && router.push(href)} tabIndex={href ? 0 : undefined} onKeyDown={(e) => { if (href && e.key === "Enter") router.push(href); }}>
                    {shown.map((c) => (
                      <TableCell key={c.key} className={cn("max-w-80 truncate", (c.type === "money" || c.type === "number") && "text-right")}>{renderCell(c, row[c.key])}</TableCell>
                    ))}
                  </TableRow>
                );
              })}
              {res && Object.keys(res.totals).length > 0 && (
                <TableRow className="bg-muted/40 font-medium hover:bg-muted/40">
                  {shown.map((c, i) => <TableCell key={c.key} className={cn((c.type === "money") && "tabular text-right")}>{i === 0 ? `Total (${res.total})` : res.totals[c.key] !== undefined ? formatMoney(res.totals[c.key]) : ""}</TableCell>)}
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        {res && res.rows.length === 0 && (
          <EmptyState className="m-4 border-0" title={hasFilters ? "No matches" : emptyTitle} description={hasFilters ? "Try removing a filter or searching for something else." : undefined} />
        )}
        {result.error && <p role="alert" className="p-4 text-sm text-destructive">{result.error instanceof ApiError ? result.error.message : "Could not load this list"}</p>}
        {res && res.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-sm text-muted-foreground">
            <span className="tabular">{(res.page - 1) * res.pageSize + 1}–{Math.min(res.total, res.page * res.pageSize)} of {res.total.toLocaleString("en-KE")}</span>
            <div className="flex items-center gap-2">
              <SimpleSelect size="sm" className="w-24" aria-label="Rows per page" value={String(state.page_size)} onChange={(v) => setState((s) => ({ ...s, page_size: Number(v), page: 1 }))} options={[10, 25, 50, 100].map((n) => ({ value: String(n), label: `${n} / page` }))} />
              <Button variant="outline" size="sm" disabled={res.page <= 1} onClick={() => setState((s) => ({ ...s, page: s.page - 1 }))}>Previous</Button>
              <Button variant="outline" size="sm" disabled={res.page >= res.pages} onClick={() => setState((s) => ({ ...s, page: s.page + 1 }))}>Next</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
