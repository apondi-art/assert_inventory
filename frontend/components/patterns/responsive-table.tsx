"use client";

import { ChevronRight } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export interface RColumn<T> {
  key: string;
  label: string;
  render?: (row: T) => React.ReactNode;
  /** The headline of the phone card (defaults to the first column). */
  primary?: boolean;
  /** Not shown on phones. */
  desktopOnly?: boolean;
  align?: "right";
}

/**
 * A table on tablets and desktops, a stack of cards on phones: no sideways scrolling, actions always reachable.
 * Pass `onRowClick` to open the record when the row (or card) is clicked or tapped; buttons and links inside a
 * row keep their own behaviour. Long text is cut off with an ellipsis (full text on hover) so rows stay one
 * line tall and the table never needs a sideways scrollbar.
 */
export function ResponsiveTable<T>({ columns, rows, rowKey, actions, empty, rowClassName, onRowClick }: {
  columns: RColumn<T>[];
  rows: T[];
  rowKey: (r: T) => string;
  actions?: (r: T) => React.ReactNode;
  empty?: React.ReactNode;
  rowClassName?: (r: T) => string | undefined;
  onRowClick?: (r: T) => void;
}) {
  const clickable = (r: T) => onRowClick && {
    role: "link" as const,
    tabIndex: 0,
    onClick: (e: React.MouseEvent) => { if (!(e.target as HTMLElement).closest("a,button,input,select,textarea,[role=button],[role=checkbox]")) onRowClick(r); },
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" && e.target === e.currentTarget) onRowClick(r); },
  };
  const rowStyle = onRowClick ? "cursor-pointer hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none" : "";
  const cell = (c: RColumn<T>, r: T) => (c.render ? c.render(r) : (((r as Record<string, unknown>)[c.key] as React.ReactNode) ?? "—"));
  const titleOf = (c: RColumn<T>, r: T) => { const v = cell(c, r); return typeof v === "string" ? v : undefined; };
  // A column whose text can get long gives way (ellipsis) when the table is too wide; short columns, numbers and
  // badges keep their natural width, so every column always fits on screen.
  const longText = new Set(columns.filter((c) => c.align !== "right" && rows.some((r) => { const v = cell(c, r); return typeof v === "string" && v.length > 28; })).map((c) => c.key));
  const longWidth = longText.size ? { width: `${Math.floor(55 / longText.size)}%` } : undefined;
  const divider = "border-r border-border/70 last:border-r-0";
  const primary = columns.find((c) => c.primary) ?? columns[0]!;
  const rest = columns.filter((c) => c !== primary && !c.desktopOnly);
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      {rows.length === 0 && <div className="p-8 text-center text-sm text-muted-foreground">{empty ?? "Nothing here yet."}</div>}
      <ul className="divide-y md:hidden">
        {rows.map((r) => (
          <li key={rowKey(r)} {...clickable(r)} className={cn("px-4 py-3.5", rowStyle, rowClassName?.(r))}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 font-medium leading-snug">{cell(primary, r)}</div>
              {onRowClick && <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />}
            </div>
            {rest.length > 0 && (
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                {rest.map((c) => (
                  <div key={c.key} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">{c.label}</dt>
                    <dd className="break-words">{cell(c, r)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {actions && <div className="mt-3 flex flex-wrap gap-2 empty:hidden">{actions(r)}</div>}
          </li>
        ))}
      </ul>
      {rows.length > 0 && (
        <div className="hidden md:block [&_[data-slot=table-container]]:overflow-visible">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                {columns.map((c) => <TableHead key={c.key} style={longText.has(c.key) ? longWidth : undefined} className={cn(divider, c.align === "right" && "text-right")}>{c.label}</TableHead>)}
                {actions && <TableHead className={cn(divider, "text-right")}><span className="sr-only">Actions</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={rowKey(r)} {...clickable(r)} className={cn(rowStyle, rowClassName?.(r))}>
                  {columns.map((c) => <TableCell key={c.key} style={longText.has(c.key) ? longWidth : undefined} title={titleOf(c, r)} className={cn(divider, "whitespace-nowrap", longText.has(c.key) && "max-w-0 truncate", c.align === "right" && "text-right")}>{cell(c, r)}</TableCell>)}
                  {actions && <TableCell className={cn(divider, "text-right")}><div className="flex justify-end gap-1.5">{actions(r)}</div></TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
