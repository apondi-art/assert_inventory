import type { Knex } from 'knex';

/**
 * LAND `polygon` was free text and is now a list of boundary corners (issue #58): an
 * array of "lat, lng" points, labelled A, B, C… in order, with at least 3 if given.
 *
 * Convert existing text the same way the previous GPS change did (20270103): what reads
 * as points becomes the corner list, and anything else moves to `boundary_notes` (free
 * text) so nothing typed is lost and the record validates again. If fewer than 3 points
 * can be read, the whole text goes to the notes. Applies to registrations still open
 * (draft, returned, submitted) and to LAND assets; posted documents are history.
 *
 * The point check is a frozen copy of parseGps in class-fields.ts.
 */
const POINT = /^\s*([-+]?\d{1,3}(?:\.\d+)?)\s*[,\s]\s*([-+]?\d{1,3}(?:\.\d+)?)\s*$/;
const fmt = (n: number) => String(Number(n.toFixed(6)));

function point(raw: string): string | null {
  const m = POINT.exec(raw);
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return `${fmt(lat)}, ${fmt(lng)}`;
}

/**
 * Points in polygon text. Each piece between semicolons, new lines, pipes or brackets is
 * tried as a point once a leading corner label ("A:", "B -", "Corner C") is taken off.
 * Text with nothing but decimal numbers and separators ("-0.1, 34.7, -0.2, 34.8 …") is read in pairs.
 */
export function readCorners(text: string): { points: string[]; rest: string[] } {
  const numbers = text.match(/[-+]?\d{1,3}\.\d+/g) ?? [];
  if (numbers.length >= 6 && numbers.length % 2 === 0 && text.replace(/[-+]?\d{1,3}\.\d+/g, '').replace(/[\s,;()[\]]/g, '') === '') {
    const pairs = Array.from({ length: numbers.length / 2 }, (_, i) => point(`${numbers[2 * i]}, ${numbers[2 * i + 1]}`));
    if (pairs.every(Boolean)) return { points: pairs as string[], rest: [] };
  }
  const points: string[] = [];
  const rest: string[] = [];
  for (const piece of text.split(/[;\n|()[\]]+/).map((s) => s.trim()).filter((s) => /[A-Za-z0-9]/.test(s))) {
    const p = point(piece.replace(/^(?:corner\s*)?[A-Za-z]\s*[:.)=-]?\s+(?=[-+\d])|^(?:corner\s*)?[A-Za-z]\s*[:.)=-]\s*/i, ''));
    if (p) points.push(p); else rest.push(piece);
  }
  return { points, rest };
}

export function convertPolygon(attrs: Record<string, unknown>): Record<string, unknown> | null {
  const raw = attrs.polygon;
  if (raw === undefined || raw === null || Array.isArray(raw)) return null;
  const { polygon: _old, ...others } = attrs;
  const text = String(raw).trim();
  if (!text) return others;
  const { points, rest } = readCorners(text);
  const keep = points.length >= 3 && points.length <= 26;
  const note = keep ? rest.join('; ') : text;
  const notes = typeof attrs.boundary_notes === 'string' ? attrs.boundary_notes.trim() : '';
  return {
    ...others,
    ...(keep && { polygon: points }),
    ...(note && { boundary_notes: notes ? `${notes}; ${note}` : note }),
  };
}

async function fix(knex: Knex, table: string, scope: (q: Knex.QueryBuilder) => Knex.QueryBuilder) {
  const rows = await scope(knex(table).where({ class_code: 'LAND' }).whereRaw("jsonb_typeof(attrs->'polygon') = 'string'")).select('id', 'attrs');
  for (const r of rows) {
    const next = convertPolygon(r.attrs ?? {});
    if (next) await knex(table).where({ id: r.id }).update({ attrs: next });
  }
}

export async function up(knex: Knex): Promise<void> {
  await fix(knex, 'assets.registration', (q) => q.whereIn('state', ['draft', 'returned', 'submitted']));
  await fix(knex, 'assets.asset', (q) => q);
}

/** Corner lists go back to text, one "A: lat, lng" per corner; the notes stay where they are. */
export async function down(knex: Knex): Promise<void> {
  for (const table of ['assets.registration', 'assets.asset']) {
    const rows = await knex(table).where({ class_code: 'LAND' }).whereRaw("jsonb_typeof(attrs->'polygon') = 'array'").select('id', 'attrs');
    for (const r of rows) {
      const text = (r.attrs.polygon as string[]).map((p, i) => `${String.fromCharCode(65 + i)}: ${p}`).join('; ');
      await knex(table).where({ id: r.id }).update({ attrs: { ...r.attrs, polygon: text } });
    }
  }
}
