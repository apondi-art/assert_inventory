import type { Knex } from 'knex';
import { z } from 'zod';
import type { Ctx } from '../../platform/context.js';
import type { Db } from '../../platform/db.js';
import { badRequest, forbidden, notFound } from '../../platform/errors.js';
import { can } from '../iam/permissions.js';
import { audit } from '../audit/audit.service.js';
import { ColumnDef, DatasetDef, filterKind, getDataset, mainFilters } from './datasets.js';

const filterSchema = z.object({
  field: z.string(),
  op: z.enum(['eq', 'ne', 'contains', 'starts_with', 'in', 'not_in', 'empty', 'not_empty', '<', '<=', '>', '>=', 'between', 'on', 'before', 'after', 'preset', 'period_range']),
  value: z.unknown().optional(),
});

export const querySchema = z.object({
  dataset: z.string(),
  columns: z.array(z.string()).optional(),
  filters: z.array(filterSchema).max(30).default([]),
  search: z.string().trim().max(200).optional(),
  as_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  group_by: z.array(z.string()).max(4).optional(),
  aggregates: z.record(z.string(), z.enum(['sum', 'count', 'avg', 'min', 'max'])).optional(),
  sort: z.array(z.object({ field: z.string(), dir: z.enum(['asc', 'desc']).default('asc') })).max(4).optional(),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(500).default(50),
});
export type QueryInput = z.infer<typeof querySchema>;

const OPS: Record<string, string[]> = {
  text: ['eq', 'ne', 'contains', 'starts_with', 'in', 'not_in', 'empty', 'not_empty'],
  number: ['eq', 'ne', '<', '<=', '>', '>=', 'between', 'empty', 'not_empty'],
  money: ['eq', 'ne', '<', '<=', '>', '>=', 'between', 'empty', 'not_empty'],
  date: ['preset', 'period_range', 'between', 'on', 'before', 'after', 'empty', 'not_empty'],
  datetime: ['preset', 'period_range', 'between', 'on', 'before', 'after', 'empty', 'not_empty'],
  enum: ['eq', 'ne', 'in', 'not_in', 'empty', 'not_empty'],
  boolean: ['eq'],
  relation: ['eq', 'ne', 'in', 'not_in', 'empty', 'not_empty'],
  json: ['empty', 'not_empty'],
};

// ── date presets, computed in EAT (UTC+3) ──
const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Financial quarters (Kenya, July–June): Q1 Jul–Sep, Q2 Oct–Dec, Q3 Jan–Mar, Q4 Apr–Jun. */
function fyQuarter(startYear: number, q: number): [string, string] {
  const m0 = 6 + 3 * (q - 1); // months since January of startYear
  const y = startYear + Math.floor(m0 / 12);
  const m = m0 % 12;
  const d = (yy: number, mm: number, dd: number) => new Date(Date.UTC(yy, mm, dd));
  return [iso(d(y, m, 1)), iso(d(y, m + 3, 0))];
}

/**
 * Named periods, computed in EAT (UTC+3). Quarters follow the County financial year (July–June).
 * Besides the quick names, a specific period can be asked for as `fy:2026` (the 2026-27 year)
 * or `fyq:2026:2` (Q2 of 2026-27, i.e. Oct–Dec 2026).
 */
export function presetRange(name: string, now = new Date()): [string, string] {
  const eat = new Date(now.getTime() + 3 * 3600_000);
  const y = eat.getUTCFullYear();
  const m = eat.getUTCMonth();
  const day = eat.getUTCDate();
  const d = (yy: number, mm: number, dd: number) => new Date(Date.UTC(yy, mm, dd));
  const sy = m >= 6 ? y : y - 1; // start year of the current financial year
  const curQ = Math.floor(((m + 6) % 12) / 3) + 1; // 1..4 within the financial year
  const fy = /^fy:(\d{4})$/.exec(name);
  if (fy) return [`${fy[1]}-07-01`, `${Number(fy[1]) + 1}-06-30`];
  const fyq = /^fyq:(\d{4}):([1-4])$/.exec(name);
  if (fyq) return fyQuarter(Number(fyq[1]), Number(fyq[2]));
  switch (name) {
    case 'today': return [iso(eat), iso(eat)];
    case 'yesterday': return [iso(d(y, m, day - 1)), iso(d(y, m, day - 1))];
    case 'this_week': { const dow = (eat.getUTCDay() + 6) % 7; return [iso(d(y, m, day - dow)), iso(d(y, m, day - dow + 6))]; }
    case 'this_month': return [iso(d(y, m, 1)), iso(d(y, m + 1, 0))];
    case 'last_month': return [iso(d(y, m - 1, 1)), iso(d(y, m, 0))];
    case 'this_quarter': return fyQuarter(sy, curQ);
    case 'last_quarter': return curQ === 1 ? fyQuarter(sy - 1, 4) : fyQuarter(sy, curQ - 1);
    case 'this_fy': return [`${sy}-07-01`, `${sy + 1}-06-30`];
    case 'last_fy': return [`${sy - 1}-07-01`, `${sy}-06-30`];
    case 'last_30': return [iso(d(y, m, day - 30)), iso(eat)];
    case 'last_90': return [iso(d(y, m, day - 90)), iso(eat)];
    default: throw badRequest(`Unknown date preset ${name}`);
  }
}

function colOf(ds: DatasetDef, ctx: Ctx, key: string): ColumnDef {
  const c = ds.columns.find((x) => x.key === key);
  if (!c) throw badRequest(`Unknown column "${key}" in ${ds.key}`);
  if (c.permission && !can(ctx.user, c.permission)) throw forbidden(`You cannot use column "${key}"`);
  return c;
}

const esc = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

function applyFilter(qb: Knex.QueryBuilder, _db: Db, c: ColumnDef, op: string, value: unknown): void {
  if (!OPS[c.type]!.includes(op)) throw badRequest(`Filter "${op}" is not available for ${c.type} column "${c.key}"`);
  const x = c.sql;
  const arr = (v: unknown) => (Array.isArray(v) ? v : [v]);
  const dateX = c.type === 'datetime' ? `(${c.sql} AT TIME ZONE 'Africa/Nairobi')::date` : `${c.sql}::date`;
  const numeric = c.type === 'number' || c.type === 'money';
  const num = (v: unknown) => {
    if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) throw badRequest(`"${String(v)}" is not a number`);
    return Number(v);
  };
  const scalar = (v: unknown) => (numeric ? num(v) : c.type === 'boolean' ? Boolean(v) : (v as string));
  const list = (v: unknown) => { const a = arr(v).map(scalar); if (!a.length) throw badRequest('Provide at least one value'); return a; };
  const cast = c.type === 'relation' ? '::text' : '';
  switch (op) {
    case 'eq': qb.whereRaw(`${x}${cast} = ?`, [c.type === 'relation' ? String(value) : scalar(value)]); break;
    case 'ne': qb.whereRaw(`${x}${cast} <> ?`, [c.type === 'relation' ? String(value) : scalar(value)]); break;
    case 'contains': qb.whereRaw(`${x}::text ILIKE ? ESCAPE '\\'`, [`%${esc(String(value ?? ''))}%`]); break;
    case 'starts_with': qb.whereRaw(`${x}::text ILIKE ? ESCAPE '\\'`, [`${esc(String(value ?? ''))}%`]); break;
    case 'in': { const l = list(value); qb.whereRaw(`${x}${cast} IN (${l.map(() => '?').join(',')})`, l.map((v) => (c.type === 'relation' ? String(v) : v))); break; }
    case 'not_in': { const l = list(value); qb.whereRaw(`${x}${cast} NOT IN (${l.map(() => '?').join(',')})`, l.map((v) => (c.type === 'relation' ? String(v) : v))); break; }
    case 'empty': qb.whereRaw(`(${x} IS NULL OR ${x}::text = '')`); break;
    case 'not_empty': qb.whereRaw(`(${x} IS NOT NULL AND ${x}::text <> '')`); break;
    case '<': qb.whereRaw(`${x} < ?`, [num(value)]); break;
    case '<=': qb.whereRaw(`${x} <= ?`, [num(value)]); break;
    case '>': qb.whereRaw(`${x} > ?`, [num(value)]); break;
    case '>=': qb.whereRaw(`${x} >= ?`, [num(value)]); break;
    case 'between': {
      const [lo, hi] = arr(value);
      if (c.type === 'date' || c.type === 'datetime') qb.whereRaw(`${dateX} BETWEEN ?::date AND ?::date`, [String(lo), String(hi)]);
      else qb.whereRaw(`${x} BETWEEN ? AND ?`, [num(lo), num(hi)]);
      break;
    }
    case 'on': qb.whereRaw(`${dateX} = ?::date`, [String(value)]); break;
    case 'before': qb.whereRaw(`${dateX} < ?::date`, [String(value)]); break;
    case 'after': qb.whereRaw(`${dateX} > ?::date`, [String(value)]); break;
    case 'preset': { const [lo, hi] = presetRange(String(value)); qb.whereRaw(`${dateX} BETWEEN ?::date AND ?::date`, [lo, hi]); break; }
    case 'period_range': {
      const v = value as { fromDate: string; toDate: string };
      if (!v?.fromDate || !v?.toDate) throw badRequest('period_range requires { fromDate, toDate }');
      qb.whereRaw(`${dateX} BETWEEN ?::date AND ?::date`, [v.fromDate, v.toDate]);
      break;
    }
  }
}

function build(db: Db, ctx: Ctx, ds: DatasetDef, q: QueryInput): Knex.QueryBuilder {
  const qb = db.queryBuilder().from(db.raw(ds.from));
  ds.scope?.(qb, ctx);
  if (q.as_at) {
    if (!ds.asAt) throw badRequest(`${ds.label} does not support "as at" reporting`);
    ds.asAt(qb, q.as_at);
  }
  for (const f of q.filters) {
    const c = colOf(ds, ctx, f.field);
    if (c.filterable === false) throw badRequest(`Column "${c.key}" cannot be filtered`);
    applyFilter(qb, db, c, f.op, f.value);
  }
  if (q.search && ds.searchColumns?.length) {
    const term = q.search;
    qb.where((w) => {
      for (const sc of ds.searchColumns!) {
        const c = colOf(ds, ctx, sc);
        w.orWhereRaw(`${c.sql}::text ILIKE ? ESCAPE '\\'`, [`%${esc(term)}%`]);
        if (term.length >= 4) w.orWhereRaw(`similarity(${c.sql}::text, ?) > 0.35`, [term]); // typo tolerance (pg_trgm)
      }
    });
  }
  return qb;
}

const maskValue = (v: unknown): unknown => {
  const s = v === null || v === undefined ? '' : String(v);
  return s.length <= 2 ? '••' : `${'•'.repeat(Math.max(2, s.length - 2))}${s.slice(-2)}`;
};

export interface QueryResult {
  dataset: string;
  columns: { key: string; label: string; type: string; width?: number; aggregate?: string }[];
  rows: Record<string, unknown>[];
  total: number;
  totals: Record<string, string>;
  page: number;
  pageSize: number;
  pages: number;
  link?: string;
  pk?: string;
}

export async function runQuery(db: Db, ctx: Ctx, input: QueryInput, opts: { noPaging?: boolean; maxRows?: number } = {}): Promise<QueryResult> {
  const q = querySchema.parse(input);
  const ds = getDataset(q.dataset);
  if (!ds) throw notFound('Dataset');
  if (!can(ctx.user, ds.viewPermission)) throw forbidden();
  const base = build(db, ctx, ds, q);

  const keys = (q.columns?.length ? q.columns : ds.defaultColumns).filter((k, i, a) => a.indexOf(k) === i);
  const cols = keys.map((k) => colOf(ds, ctx, k));
  const pii = cols.some((c) => c.mask === 'pii');
  const canUnmask = can(ctx.user, 'reporting.dataset.export_pii');

  const [{ count }] = (await base.clone().clearSelect().count({ count: '*' })) as unknown as { count: string }[];
  let totalRows = Number(count);

  // totals for the whole filtered set (not just the page)
  const totals: Record<string, string> = {};
  const moneyCols = cols.filter((c) => c.type === 'money');
  if (moneyCols.length && !q.group_by?.length) {
    const sums = await base.clone().clearSelect().select(moneyCols.map((c) => db.raw(`COALESCE(SUM(${c.sql}), 0)::text AS ??`, [c.key]))).first();
    for (const c of moneyCols) totals[c.key] = String((sums as Record<string, unknown>)?.[c.key] ?? '0');
  }

  let sel: Knex.QueryBuilder = base.clone();
  const outCols: QueryResult['columns'] = [];
  if (q.group_by?.length) {
    const g = q.group_by.map((k) => colOf(ds, ctx, k));
    for (const c of g) { sel = sel.select(db.raw(`${c.sql} AS ??`, [c.key])).groupByRaw(c.sql); outCols.push({ key: c.key, label: c.label, type: c.type, width: c.width }); }
    const aggs = Object.entries(q.aggregates ?? { _count: 'count' });
    for (const [k, fn] of aggs) {
      const c = k === '_count' ? null : colOf(ds, ctx, k);
      const expr = fn === 'count' ? `COUNT(${c ? c.sql : '*'})` : `${fn.toUpperCase()}(${c!.sql})`;
      const alias = `${fn}_${k === '_count' ? 'rows' : k}`;
      sel = sel.select(db.raw(`${expr}::text AS ??`, [alias]));
      outCols.push({ key: alias, label: `${fn} ${c?.label ?? 'rows'}`, type: fn === 'count' ? 'number' : c!.type, aggregate: fn });
    }
    const groups = await db.queryBuilder().from(sel.clone().as('g')).count({ count: '*' });
    totalRows = Number((groups[0] as unknown as { count: string }).count);
  } else {
    for (const c of cols) { sel = sel.select(db.raw(`${c.sql} AS ??`, [c.key])); outCols.push({ key: c.key, label: c.label, type: c.type, width: c.width }); }
    if (ds.pk) sel = sel.select(db.raw(`${ds.pk} AS ??`, ['__pk']));
  }

  const sort = q.sort?.length ? q.sort : q.group_by?.length ? [] : ds.defaultSort ?? [];
  for (const s of sort) {
    const isAgg = outCols.some((o) => o.key === s.field && o.aggregate);
    if (isAgg) { sel = sel.orderByRaw(`"${s.field}" ${s.dir === 'desc' ? 'DESC' : 'ASC'}`); continue; }
    const c = colOf(ds, ctx, s.field);
    if (c.sortable === false) throw badRequest(`Column "${c.key}" cannot be sorted`);
    sel = sel.orderByRaw(`${c.sql} ${s.dir === 'desc' ? 'DESC' : 'ASC'} NULLS LAST`);
  }
  if (ds.pk && !q.group_by?.length) sel = sel.orderByRaw(`${ds.pk} ASC`); // stable paging

  const pageSize = opts.noPaging ? (opts.maxRows ?? 50_000) : q.page_size;
  sel = sel.limit(pageSize).offset(opts.noPaging ? 0 : (q.page - 1) * pageSize);
  const raw = (await sel) as Record<string, unknown>[];

  const rows = raw.map((r) => {
    const out: Record<string, unknown> = { ...r };
    for (const c of cols) if (c.mask === 'pii' && !canUnmask && out[c.key] != null) out[c.key] = maskValue(out[c.key]);
    return out;
  });
  if (pii && canUnmask && rows.length) {
    await audit(db, ctx, { action: 'view_sensitive', objectType: `dataset:${ds.key}`, reason: `unmasked ${cols.filter((c) => c.mask).map((c) => c.key).join(', ')}`, after: { rows: rows.length } });
  }
  return { dataset: ds.key, columns: outCols, rows, total: totalRows, totals, page: q.page, pageSize, pages: Math.max(1, Math.ceil(totalRows / pageSize)), link: ds.link, pk: ds.pk };
}

export const optionsSchema = z.object({
  column: z.string(),
  /** Text typed into the list of values. */
  search: z.string().trim().max(200).optional(),
  /** What the list is already narrowed by, so counts match what the user is looking at. */
  query: querySchema.pick({ filters: true, search: true, as_at: true }).partial().default({}),
  limit: z.number().int().min(1).max(200).default(50),
});
export type OptionsInput = z.infer<typeof optionsSchema>;

/**
 * The distinct values of one column, for a tick-list filter. Same permission and scope rules as the
 * query itself. The column's own filter is left out so the user can add to what is already ticked.
 */
export async function filterOptions(db: Db, ctx: Ctx, key: string, input: OptionsInput) {
  const ds = getDataset(key);
  if (!ds) throw notFound('Dataset');
  if (!can(ctx.user, ds.viewPermission)) throw forbidden();
  const c = colOf(ds, ctx, input.column);
  if (c.mask === 'pii' && !can(ctx.user, 'reporting.dataset.export_pii')) throw forbidden(`You cannot list the values of "${c.label}"`);
  if (filterKind(c) !== 'choices') throw badRequest(`"${c.label}" is not filtered by choosing values`);
  const { filters = [], search, as_at } = input.query;
  const q = querySchema.parse({ dataset: key, search, as_at, filters: filters.filter((f) => f.field !== c.key) });
  const qb = build(db, ctx, ds, q).whereRaw(`(${c.sql}) IS NOT NULL AND (${c.sql})::text <> ''`);
  if (input.search) qb.whereRaw(`(${c.sql})::text ILIKE ? ESCAPE '\\'`, [`%${esc(input.search)}%`]);
  const rows = (await qb.select(db.raw(`(${c.sql})::text AS value, count(*)::int AS count`)).groupByRaw('1').orderByRaw('1').limit(input.limit + 1)) as { value: string; count: number }[];
  return { options: rows.slice(0, input.limit), more: rows.length > input.limit };
}

export function describeDataset(ds: DatasetDef, ctx: Ctx) {
  const visible = ds.columns.filter((c) => !c.permission || can(ctx.user, c.permission));
  const kind = (c: ColumnDef) => (c.mask === 'pii' && filterKind(c) === 'choices' && !can(ctx.user, 'reporting.dataset.export_pii') ? 'text' : filterKind(c));
  return {
    mainFilters: mainFilters(ds).filter((k) => visible.some((c) => c.key === k && kind(c) !== 'none')),
    key: ds.key, label: ds.label, module: ds.module, description: ds.description, defaultColumns: ds.defaultColumns, defaultSort: ds.defaultSort, dateFields: ds.dateFields ?? [],
    searchable: !!ds.searchColumns?.length, supportsAsAt: !!ds.asAt, link: ds.link,
    columns: visible.map((c) => ({
      filterKind: kind(c),
      key: c.key, label: c.label, type: c.type, enumValues: c.enumValues, filterable: c.filterable !== false, sortable: c.sortable !== false, groupable: c.groupable ?? (c.type === 'text' || c.type === 'enum' || c.type === 'relation'),
      ops: OPS[c.type], masked: c.mask === 'pii',
    })),
  };
}
