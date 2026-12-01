"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { CheckList } from "@/components/patterns/check-list";

/** Tick any number from a list; none ticked means "any". */
export function PickMany({ label, options, value, onChange }: { label: string; options: { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState("");
  const shown = options.filter((o) => o.label.toLowerCase().includes(text.trim().toLowerCase()));
  return (
    <fieldset className="grid content-start gap-1.5 rounded-lg border p-2.5">
      <legend className="px-1 text-sm font-medium">{label} <span className="font-normal text-muted-foreground">{value.length ? `(${value.length})` : "(any)"}</span></legend>
      {options.length > 8 && <Input aria-label={`Search ${label}`} placeholder="Search…" value={text} onChange={(e) => setText(e.target.value)} className="h-9" />}
      <CheckList options={shown} picked={value} onToggle={(v, on) => onChange(on ? [...value, v] : value.filter((x) => x !== v))} className="max-h-36" />
      {shown.length === 0 && <p className="px-1 py-1 text-sm text-muted-foreground">Nothing matches.</p>}
    </fieldset>
  );
}
