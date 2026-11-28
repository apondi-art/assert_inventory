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
