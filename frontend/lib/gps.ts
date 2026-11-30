/**
 * GPS points as the server stores them: "lat, lng" in decimal degrees (WGS 84).
 *
 * The rules are a copy of `parseGps` in backend/src/modules/assets/class-fields.ts
 * (the packages build separately, so they cannot share a module).
 * backend/tests/gps-parity.test.ts fails if the two copies disagree; change both together.
 */

const POINT = /^\s*([-+]?\d{1,3}(?:\.\d+)?)\s*[,\s]\s*([-+]?\d{1,3}(?:\.\d+)?)\s*$/;

/** "lat, lng" with at most six decimals (about 0.1 m). */
export function formatGps(lat: number, lng: number): string {
  const fmt = (n: number) => String(Number(n.toFixed(6)));
  return `${fmt(lat)}, ${fmt(lng)}`;
}

/** The point in `raw`, or null when it is not a point on Earth. */
export function gpsPoint(raw: string): { lat: number; lng: number } | null {
  const m = POINT.exec(raw);
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

/** `raw` in the one form the server stores, or null. Same contract as the backend's parseGps. */
export function parseGps(raw: string): string | null {
  const p = gpsPoint(raw);
  return p ? formatGps(p.lat, p.lng) : null;
}

/** Labels for the points of a list: A, B, C… */
export const pointLabel = (i: number) => String.fromCharCode(65 + i);

/**
 * Problems with a list of points as the form holds it (one row per line), by the server's
 * rules (`parseGpsList` in backend class-fields.ts; the parity test checks both agree on
 * which lists are valid). Blank rows at the end are ignored; a blank row before a filled
 * one is not, since it would shift every later letter. An empty list has no problems.
 */
export function gpsListProblems(text: string, limits: { min: number; max: number }): string[] {
  const rows = text.split(/\r?\n/).map((r) => r.trim());
  while (rows.length && rows[rows.length - 1] === "") rows.pop();
  const out: string[] = [];
  rows.forEach((r, i) => {
    if (r === "") out.push(`Corner ${pointLabel(i)} is empty. Fill it in or remove it.`);
    else if (!parseGps(r)) out.push(`Corner ${pointLabel(i)} is not a point.`);
  });
  if (rows.length && rows.length < limits.min) out.push(`Give at least ${limits.min} corners, or none.`);
  if (rows.length > limits.max) out.push(`At most ${limits.max} corners.`);
  return out;
}
