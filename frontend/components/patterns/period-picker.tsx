"use client";

import React from "react";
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

interface FinancialYear { id: string; code: string; start_year: number }
interface Period { id: string; number: number; starts_on: string; ends_on: string; is_adjustment: boolean; status: string }

const MONTH_NAMES = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun"];
const periodLabel2 = (p: Period) => p.is_adjustment ? "Period 13 · Year-end adj." : `Period ${p.number} · ${MONTH_NAMES[p.number - 1]}`;

export interface PeriodRangeValue {
  fromDate: string;
  toDate: string;
  fromLabel: string;
  toLabel: string;
}

/** Pick a range: from one financial-period to another (possibly across financial years). */
export function PeriodRangePicker({ value, onChange }: { value: PeriodRangeValue | null; onChange: (v: PeriodRangeValue) => void }) {
  const fys = useQuery({ queryKey: ["fys"], queryFn: () => api.get<FinancialYear[]>("/core/financial-years"), staleTime: 5 * 60_000 });

  const allFys = fys.data ?? [];
  const fyOptions = allFys.map((f) => ({ value: f.id, label: `${fyLabel(f.start_year)} (Jul ${f.start_year} – Jun ${f.start_year + 1})` }));

  const [fromFyId, setFromFyId] = React.useState(() => allFys[0]?.id ?? "");
  const [toFyId, setToFyId] = React.useState(() => allFys[0]?.id ?? "");
  const [fromPeriodId, setFromPeriodId] = React.useState("");
  const [toPeriodId, setToPeriodId] = React.useState("");

  const fromPeriodsQ = useQuery({
    queryKey: ["periods", fromFyId],
    queryFn: () => api.get<Period[]>("/core/periods", { financialYearId: fromFyId }),
    enabled: !!fromFyId,
    staleTime: 5 * 60_000,
  });
  const toPeriodsQ = useQuery({
    queryKey: ["periods", toFyId],
    queryFn: () => api.get<Period[]>("/core/periods", { financialYearId: toFyId }),
    enabled: !!toFyId,
    staleTime: 5 * 60_000,
  });

  const fromPeriods = (fromPeriodsQ.data ?? []).filter((p) => !p.is_adjustment);
  const toPeriods = (toPeriodsQ.data ?? []).filter((p) => !p.is_adjustment);

  React.useEffect(() => {
    if (allFys.length && !fromFyId) { setFromFyId(allFys[0]!.id); setToFyId(allFys[0]!.id); }
  }, [allFys, fromFyId]);

  React.useEffect(() => {
    if (fromPeriods.length && !fromPeriodId) setFromPeriodId(fromPeriods[0]!.id);
  }, [fromPeriods, fromPeriodId]);

  React.useEffect(() => {
    if (toPeriods.length && !toPeriodId) setToPeriodId(toPeriods[toPeriods.length - 1]!.id);
  }, [toPeriods, toPeriodId]);

  function emit(fPid: string, tPid: string) {
    const fp = fromPeriods.find((p) => p.id === fPid) ?? toPeriods.find((p) => p.id === fPid);
    const tp = toPeriods.find((p) => p.id === tPid) ?? fromPeriods.find((p) => p.id === tPid);
    if (!fp || !tp) return;
    const fromFy = allFys.find((f) => f.id === fromFyId);
    const toFy = allFys.find((f) => f.id === toFyId);
    onChange({
      fromDate: fp.starts_on,
      toDate: tp.ends_on,
      fromLabel: `${periodLabel2(fp)} ${fromFy ? fyLabel(fromFy.start_year) : ""}`,
      toLabel: `${periodLabel2(tp)} ${toFy ? fyLabel(toFy.start_year) : ""}`,
    });
  }

  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <Label>From financial year</Label>
        <SimpleSelect value={fromFyId} onChange={(v) => { setFromFyId(v); setFromPeriodId(""); }} options={fyOptions} placeholder="Choose year…" />
      </div>
      {fromPeriods.length > 0 && (
        <div className="grid gap-1.5">
          <Label>From period</Label>
          <SimpleSelect
            value={fromPeriodId}
            onChange={(v) => { setFromPeriodId(v); emit(v, toPeriodId); }}
            options={fromPeriods.map((p) => ({ value: p.id, label: periodLabel2(p) }))}
            placeholder="Choose period…"
          />
        </div>
      )}
      <div className="grid gap-1.5">
        <Label>To financial year</Label>
        <SimpleSelect value={toFyId} onChange={(v) => { setToFyId(v); setToPeriodId(""); }} options={fyOptions} placeholder="Choose year…" />
      </div>
      {toPeriods.length > 0 && (
        <div className="grid gap-1.5">
          <Label>To period</Label>
          <SimpleSelect
            value={toPeriodId}
            onChange={(v) => { setToPeriodId(v); emit(fromPeriodId, v); }}
            options={toPeriods.map((p) => ({ value: p.id, label: periodLabel2(p) }))}
            placeholder="Choose period…"
          />
        </div>
      )}
      {value && (
        <p className="text-xs text-muted-foreground">
          {value.fromDate} → {value.toDate}
        </p>
      )}
    </div>
  );
}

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
