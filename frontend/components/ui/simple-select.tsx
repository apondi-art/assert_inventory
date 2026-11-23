"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface Option {
  value: string;
  label: string;
}

// Base UI treats "" as "no value" and shows the placeholder, so options with
// value "" (e.g. "All states") would render as an unlabelled "Select…".
// Map "" to an internal sentinel so such options display their label.
const EMPTY = "__empty__";
const toInner = (v: string) => (v === "" ? EMPTY : v);
const toOuter = (v: string) => (v === EMPTY ? "" : v);

/** Thin wrapper over the Base UI select: value + onChange + options. */
export function SimpleSelect({
  value,
  onChange,
  options,
  placeholder = "Select…",
  className,
  size,
  disabled,
  id,
  "aria-label": ariaLabel,
}: {
  value: string | null | undefined;
  onChange: (v: string) => void;
  options: Option[];
  placeholder?: string;
  className?: string;
  size?: "sm" | "default";
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
}) {
  const items = options.map((o) => ({ value: toInner(o.value), label: o.label }));
  const hasEmpty = options.some((o) => o.value === "");
  const inner = value == null || (value === "" && !hasEmpty) ? null : toInner(value);
  return (
    <Select items={items} value={inner} onValueChange={(v) => v !== null && onChange(toOuter(v as string))} disabled={disabled}>
      <SelectTrigger id={id} size={size} className={className ?? "w-full"} aria-label={ariaLabel}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {items.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
