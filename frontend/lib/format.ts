const EAT = "Africa/Nairobi";

export function formatMoney(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  if (Number.isNaN(n)) return String(v);
  return new Intl.NumberFormat("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
}
export const formatNumber = (v: string | number | null | undefined) =>
  v === null || v === undefined || v === "" ? "—" : new Intl.NumberFormat("en-KE", { maximumFractionDigits: 3 }).format(Number(v));

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A day, e.g. "05 Dec 2026". A timestamp is shown as its day in EAT. A plain "YYYY-MM-DD" (a Postgres
 * `date` column) is a calendar day with no time zone, so it is shown as written.
 */
export function formatDate(v: string | Date | null | undefined): string {
  if (!v) return "—";
  const dateOnly = typeof v === "string" && DATE_ONLY.test(v);
  return new Intl.DateTimeFormat("en-KE", { timeZone: dateOnly ? "UTC" : EAT, day: "2-digit", month: "short", year: "numeric" }).format(new Date(v));
}
/** Today's date in EAT as "YYYY-MM-DD", for date inputs. */
export const todayEat = (): string => new Intl.DateTimeFormat("en-CA", { timeZone: EAT }).format(new Date());
export function formatDateTime(v: string | Date | null | undefined): string {
  if (!v) return "—";
  return new Intl.DateTimeFormat("en-KE", { timeZone: EAT, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(v));
}
export function timeAgo(v: string | Date | null | undefined): string {
  if (!v) return "";
  const s = Math.round((Date.now() - new Date(v).getTime()) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 14) return `${d} d ago`;
  return formatDate(v);
}
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
export const humanize = (s: string) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
