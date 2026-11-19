"use client";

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

/** A table on tablets and desktops, a stack of cards on phones: no sideways scrolling, actions always reachable. */
export function ResponsiveTable<T>({ columns, rows, rowKey, actions, empty, rowClassName }: {
  columns: RColumn<T>[];
  rows: T[];
  rowKey: (r: T) => string;
  actions?: (r: T) => React.ReactNode;
  empty?: React.ReactNode;
  rowClassName?: (r: T) => string | undefined;
}) {
  const cell = (c: RColumn<T>, r: T) => (c.render ? c.render(r) : (((r as Record<string, unknown>)[c.key] as React.ReactNode) ?? "—"));
  const primary = columns.find((c) => c.primary) ?? columns[0]!;
  const rest = columns.filter((c) => c !== primary && !c.desktopOnly);
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      {rows.length === 0 && <div className="p-8 text-center text-sm text-muted-foreground">{empty ?? "Nothing here yet."}</div>}
      <ul className="divide-y md:hidden">
        {rows.map((r) => (
          <li key={rowKey(r)} className={cn("px-4 py-3.5", rowClassName?.(r))}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 font-medium leading-snug">{cell(primary, r)}</div>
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
        <div className="hidden overflow-x-auto md:block">
          <Table>
            <TableHeader>
              <TableRow>
                {columns.map((c) => <TableHead key={c.key} className={cn(c.align === "right" && "text-right")}>{c.label}</TableHead>)}
                {actions && <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={rowKey(r)} className={rowClassName?.(r)}>
                  {columns.map((c) => <TableCell key={c.key} className={cn(c.align === "right" && "text-right")}>{cell(c, r)}</TableCell>)}
                  {actions && <TableCell className="text-right"><div className="flex justify-end gap-1.5">{actions(r)}</div></TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
