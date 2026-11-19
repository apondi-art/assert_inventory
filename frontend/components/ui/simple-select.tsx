"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface Option {
  value: string;
  label: string;
}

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
  return (
    <Select items={options} value={value ?? null} onValueChange={(v) => v !== null && onChange(v as string)} disabled={disabled}>
      <SelectTrigger id={id} size={size} className={className ?? "w-full"} aria-label={ariaLabel}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
