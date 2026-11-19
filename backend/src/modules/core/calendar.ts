import type { Db } from '../../platform/db.js';

/** Kenya is UTC+3 all year. Working time for SLAs: Mon–Fri 08:00–17:00 EAT, excluding public holidays (configurable later). */
const EAT_OFFSET_H = 3;
const DAY_START = 8;
const DAY_END = 17;

const eat = (d: Date) => new Date(d.getTime() + EAT_OFFSET_H * 3600_000);
const fromEat = (d: Date) => new Date(d.getTime() - EAT_OFFSET_H * 3600_000);
const dayKey = (e: Date) => e.toISOString().slice(0, 10);

export async function loadHolidays(db: Db, from: Date, to: Date): Promise<Set<string>> {
  const rows = await db('core.public_holiday').whereBetween('on_date', [from.toISOString().slice(0, 10), to.toISOString().slice(0, 10)]);
  return new Set(rows.map((r) => (r.on_date instanceof Date ? r.on_date.toISOString().slice(0, 10) : String(r.on_date))));
}

const isWorkday = (e: Date, holidays: Set<string>) => {
  const dow = e.getUTCDay();
  return dow >= 1 && dow <= 5 && !holidays.has(dayKey(e));
};

/** Add `hours` of working time to `from`. Pure given the holiday set, so it is easy to test. */
export function addWorkingHours(from: Date, hours: number, holidays: Set<string>): Date {
  let e = eat(from);
  let remaining = hours * 60; // minutes
  for (let guard = 0; guard < 3650 && remaining > 0; guard++) {
    if (!isWorkday(e, holidays)) {
      e = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate() + 1, DAY_START, 0));
      continue;
    }
    const startMin = DAY_START * 60;
    const endMin = DAY_END * 60;
    const nowMin = e.getUTCHours() * 60 + e.getUTCMinutes();
    if (nowMin < startMin) {
      e = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate(), DAY_START, 0));
      continue;
    }
    if (nowMin >= endMin) {
      e = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate() + 1, DAY_START, 0));
      continue;
    }
    const avail = endMin - nowMin;
    if (remaining <= avail) {
      e = new Date(e.getTime() + remaining * 60_000);
      remaining = 0;
    } else {
      remaining -= avail;
      e = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate() + 1, DAY_START, 0));
    }
  }
  return fromEat(e);
}

/** Working hours elapsed between two instants (used for SLA percentages). */
export function workingHoursBetween(from: Date, to: Date, holidays: Set<string>): number {
  if (to <= from) return 0;
  let minutes = 0;
  let cursor = eat(from);
  const end = eat(to);
  for (let guard = 0; guard < 3650 && cursor < end; guard++) {
    const dayEnd = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate(), DAY_END, 0));
    const dayStart = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate(), DAY_START, 0));
    if (isWorkday(cursor, holidays)) {
      const s = cursor > dayStart ? cursor : dayStart;
      const f = end < dayEnd ? end : dayEnd;
      if (f > s) minutes += (f.getTime() - s.getTime()) / 60_000;
    }
    cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate() + 1, 0, 0));
  }
  return minutes / 60;
}
