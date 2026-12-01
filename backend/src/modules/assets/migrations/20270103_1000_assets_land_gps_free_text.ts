import type { Knex } from 'knex';

/**
 * LAND `gps` used to be free text and is now a "lat, lng" point. A value that is
 * not a point (e.g. "near the river") would fail validation the next time the
 * record is saved or submitted, with no way to fix it but clearing the field.
 *
 * Move such values into `nearest_town` ("Nearest town / location"), which is
 * free text, so nothing typed is lost and the record validates again. Applies to
 * registrations still open (draft, returned, submitted) and to LAND assets.
 * Posted documents are history and are left as they were.
 *
 * The point check is a frozen copy of parseGps in class-fields.ts.
 */
const isPoint = (raw: unknown): boolean => {
  if (typeof raw !== 'string') return false;
  const m = /^\s*([-+]?\d{1,3}(?:\.\d+)?)\s*[,\s]\s*([-+]?\d{1,3}(?:\.\d+)?)\s*$/.exec(raw);
  return !!m && Math.abs(Number(m[1])) <= 90 && Math.abs(Number(m[2])) <= 180;
};

export function moveFreeTextGps(attrs: Record<string, unknown>): Record<string, unknown> | null {
  const gps = attrs.gps;
  if (gps === undefined || gps === null || (typeof gps === 'string' && gps.trim() === '')) return null;
  if (isPoint(gps)) return null;
  const text = String(gps).trim();
  const town = typeof attrs.nearest_town === 'string' ? attrs.nearest_town.trim() : '';
  const { gps: _dropped, ...rest } = attrs;
  return { ...rest, nearest_town: town ? `${town}; ${text}` : text };
}

async function fix(knex: Knex, table: string, scope: (q: Knex.QueryBuilder) => Knex.QueryBuilder) {
  const rows = await scope(knex(table).where({ class_code: 'LAND' }).whereRaw("attrs \\? 'gps'")).select('id', 'attrs');
  for (const r of rows) {
    const next = moveFreeTextGps(r.attrs ?? {});
    if (next) await knex(table).where({ id: r.id }).update({ attrs: next });
  }
}

export async function up(knex: Knex): Promise<void> {
  await fix(knex, 'assets.registration', (q) => q.whereIn('state', ['draft', 'returned', 'submitted']));
  await fix(knex, 'assets.asset', (q) => q);
}

/** One-way: the moved text stays in nearest_town. */
export async function down(): Promise<void> {}
