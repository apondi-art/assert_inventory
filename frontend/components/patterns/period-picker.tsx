"use client";

import { useQuery } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { SimpleSelect } from "@/components/ui/simple-select";
import { api } from "@/lib/api";

export const QUICK_PERIODS = [
  { value: "today", label: "Today" },
  { value: "this_week", label: "This week" },
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "this_quarter", label: "This quarter" },
  { value: "last_quarter", label: "Last quarter" },
  { value: "this_fy", label: "This financial year" },
  { value: "last_fy", label: "Last financial year" },
  { value: "last_30", label: "Last 30 days" },
  { value: "last_90", label: "Last 90 days" },
];

/** Quarters follow the County financial year (July–June). */
export const QUARTERS = [
  { value: "1", label: "Q1 · July – September" },
  { value: "2", label: "Q2 · October – December" },
  { value: "3", label: "Q3 · January – March" },
  { value: "4", label: "Q4 · April – June" },
];

const fyLabel = (y: string | number) => `${y}-${String((Number(y) + 1) % 100).padStart(2, "0")}`;

/** Human wording for a period value, used on filter chips. */
export function periodLabel(value: string): string {
  const fy = /^fy:(\d{4})$/.exec(value);
  if (fy) return `Financial year ${fyLabel(fy[1]!)}`;
  const q = /^fyq:(\d{4}):([1-4])$/.exec(value);
  if (q) return `${QUARTERS[Number(q[2]) - 1]!.label.split(" · ")[0]} ${fyLabel(q[1]!)} (${QUARTERS[Number(q[2]) - 1]!.label.split(" · ")[1]})`;
  return QUICK_PERIODS.find((p) => p.value === value)?.label ?? value;
}

type Mode = "quick" | "year" | "quarter";
const modeOf = (v: string): Mode => (v.startsWith("fyq:") ? "quarter" : v.startsWith("fy:") ? "year" : "quick");

/** Choose a quick period, a whole financial year, or one quarter of a financial year. */
export function PeriodPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const fys = useQuery({ queryKey: ["fys"], queryFn: () => api.get<{ code: string }[]>("/core/financial-years"), staleTime: 5 * 60_000 });
  const startYears = (() => {
    const fromDb = (fys.data ?? []).map((f) => f.code.slice(0, 4));
    const now = new Date();
    const cur = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
    const set = new Set([...fromDb, ...[cur + 1, cur, cur - 1, cur - 2, cur - 3].map(String)]);
    return [...set].sort().reverse();
  })();
  const mode = modeOf(value);
  const year = /^fyq?:(\d{4})/.exec(value)?.[1] ?? startYears[1] ?? startYears[0]!;
  const quarter = /^fyq:\d{4}:([1-4])$/.exec(value)?.[1] ?? "1";
  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <Label>Period</Label>
        <SimpleSelect
          value={mode === "quick" ? value || null : mode}
          onChange={(v) => onChange(v === "year" ? `fy:${year}` : v === "quarter" ? `fyq:${year}:${quarter}` : v)}
          placeholder="Choose a period"
          options={[...QUICK_PERIODS, { value: "year", label: "A financial year…" }, { value: "quarter", label: "A quarter of a financial year…" }]}
        />
      </div>
      {mode !== "quick" && (
        <div className="grid gap-1.5">
          <Label>Financial year</Label>
          <SimpleSelect value={year} onChange={(y) => onChange(mode === "year" ? `fy:${y}` : `fyq:${y}:${quarter}`)} options={startYears.map((y) => ({ value: y, label: `${fyLabel(y)} (Jul ${y} – Jun ${Number(y) + 1})` }))} />
        </div>
      )}
      {mode === "quarter" && (
        <div className="grid gap-1.5">
          <Label>Quarter</Label>
          <SimpleSelect value={quarter} onChange={(q) => onChange(`fyq:${year}:${q}`)} options={QUARTERS} />
        </div>
      )}
    </div>
  );
}
