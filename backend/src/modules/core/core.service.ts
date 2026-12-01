import type { Db } from '../../platform/db.js';
import { AppError, ErrorCode, badRequest, conflict, forbidden, invalidState, notFound, sodViolation } from '../../platform/errors.js';
import type { Ctx } from '../../platform/context.js';
import { audit } from '../audit/audit.service.js';
import { toDateOnly } from '../../utils/conventions.js';

// ── organisation tree ───────────────────────────────────────────────────────
export const ORG_KINDS = ['county', 'department', 'municipality', 'directorate', 'subcounty', 'ward', 'station', 'building', 'room', 'store'] as const;
export type OrgKind = (typeof ORG_KINDS)[number];

export const ALLOWED_PARENTS: Record<OrgKind, (OrgKind | null)[]> = {
  county: [null],
  department: ['county'],
  municipality: ['county'],
  directorate: ['department', 'municipality'],
  subcounty: ['department', 'municipality', 'directorate'],
  ward: ['subcounty', 'municipality'],
  station: ['department', 'municipality', 'directorate', 'subcounty', 'ward'],
  building: ['station', 'department', 'municipality'],
  room: ['building', 'station'],
  store: ['department', 'municipality', 'directorate', 'station', 'building'],
};

export const listOrg = (db: Db, opts: { kind?: string; parentId?: string; includeInactive?: boolean } = {}) =>
  db('core.org_unit').modify((q) => {
    if (opts.kind) q.where({ kind: opts.kind });
    if (opts.parentId) q.where({ parent_id: opts.parentId });
    if (!opts.includeInactive) q.where({ active: true });
  }).orderBy(['kind', 'name']);

export async function createOrgUnit(db: Db, ctx: Ctx, input: { kind: OrgKind; parentId?: string | null; code: string; name: string; unitType?: string; isMainStore?: boolean }) {
  const parent = input.parentId ? await db('core.org_unit').where({ id: input.parentId }).first() : null;
  if (input.parentId && !parent) throw notFound('Parent unit');
  const pk = (parent?.kind ?? null) as OrgKind | null;
  if (!ALLOWED_PARENTS[input.kind].includes(pk)) throw badRequest(`A ${input.kind} cannot sit under ${pk ?? 'nothing'}`);
  if (input.isMainStore) {
    const exists = await db('core.org_unit').where({ is_main_store: true, active: true }).first();
    if (exists) throw conflict('A Main County Store already exists');
  }
  const [u] = await db('core.org_unit').insert({
    kind: input.kind, parent_id: input.parentId ?? null, code: input.code.toUpperCase(), name: input.name, unit_type: input.unitType ?? null,
    is_main_store: input.isMainStore ?? false, created_by: ctx.user.id,
  }).returning('*');
  await audit(db, ctx, { action: 'create', objectType: 'org_unit', objectId: u.id, after: u });
  return u;
}

export async function updateOrgUnit(db: Db, ctx: Ctx, id: string, patch: { name?: string; unitType?: string | null; active?: boolean; parentId?: string | null; rowVersion: number }) {
  const before = await db('core.org_unit').where({ id }).first();
  if (!before) throw notFound('Unit');
  if (patch.parentId !== undefined && patch.parentId !== before.parent_id) {
    const parent = patch.parentId ? await db('core.org_unit').where({ id: patch.parentId }).first() : null;
    if (!ALLOWED_PARENTS[before.kind as OrgKind].includes((parent?.kind ?? null) as OrgKind | null)) throw badRequest('That parent is not allowed for this kind of unit');
    // no cycles
    let cur = parent;
    while (cur) {
      if (cur.id === id) throw badRequest('A unit cannot move under itself');
      cur = cur.parent_id ? await db('core.org_unit').where({ id: cur.parent_id }).first() : null;
    }
  }
  const n = await db('core.org_unit').where({ id, row_version: patch.rowVersion }).update({
    name: patch.name ?? before.name,
    unit_type: patch.unitType === undefined ? before.unit_type : patch.unitType,
    active: patch.active ?? before.active,
    parent_id: patch.parentId === undefined ? before.parent_id : patch.parentId,
    effective_to: patch.active === false ? db.raw('current_date') : before.effective_to,
    updated_by: ctx.user.id,
    row_version: db.raw('row_version + 1'),
  });
  if (n === 0) throw new AppError(409, 'This unit was changed by someone else. Refresh and try again.', ErrorCode.VERSION_CONFLICT);
  await audit(db, ctx, { action: 'update', objectType: 'org_unit', objectId: id, before, after: patch });
}

/** All descendant ids of a unit (inclusive). Used to expand a department scope to its stations, stores, etc. */
export async function descendantIds(db: Db, id: string): Promise<string[]> {
  const r = await db.raw(
    `WITH RECURSIVE t AS (SELECT id FROM core.org_unit WHERE id = ? UNION ALL SELECT o.id FROM core.org_unit o JOIN t ON o.parent_id = t.id) SELECT id FROM t`, [id]);
  return r.rows.map((x: { id: string }) => x.id);
}

/** The department or municipality that owns a unit (walks up the tree). */
export async function owningDepartment(db: Db, id: string): Promise<string | null> {
  const r = await db.raw(
    `WITH RECURSIVE t AS (SELECT id, parent_id, kind FROM core.org_unit WHERE id = ? UNION ALL SELECT o.id, o.parent_id, o.kind FROM core.org_unit o JOIN t ON o.id = t.parent_id)
     SELECT id FROM t WHERE kind IN ('department','municipality') LIMIT 1`, [id]);
  return r.rows[0]?.id ?? null;
}

// ── code tables ─────────────────────────────────────────────────────────────
export const listCodeSets = (db: Db) =>
  db('core.code_set as s').leftJoin('core.code_value as v', function () { this.on('v.set_code', 's.code').andOn('v.active', db.raw('true')); })
    .groupBy('s.code').select('s.code', 's.name', 's.description', 's.hierarchical', 's.attrs_schema', 's.system').count({ values: 'v.id' }).orderBy('s.name');

export const listCodeValues = (db: Db, setCode: string, opts: { includeInactive?: boolean; q?: string } = {}) =>
  db('core.code_value').where({ set_code: setCode }).modify((q) => {
    if (!opts.includeInactive) q.where({ active: true });
    if (opts.q) q.whereILike('name', `%${opts.q}%`);
  }).orderBy(['sort_order', 'name']);

export async function createCodeValue(db: Db, ctx: Ctx, setCode: string, input: { code: string; name: string; attrs?: Record<string, unknown>; parentId?: string | null; sortOrder?: number }) {
  const set = await db('core.code_set').where({ code: setCode }).first();
  if (!set) throw notFound('Code table');
  const [v] = await db('core.code_value').insert({
    set_code: setCode, code: input.code.toUpperCase(), name: input.name, attrs: JSON.stringify(input.attrs ?? {}), parent_id: input.parentId ?? null,
    sort_order: input.sortOrder ?? 0, created_by: ctx.user.id,
  }).returning('*');
  await audit(db, ctx, { action: 'create', objectType: `code:${setCode}`, objectId: v.id, after: v });
  return v;
}

export async function updateCodeValue(db: Db, ctx: Ctx, id: string, patch: { name?: string; attrs?: Record<string, unknown>; active?: boolean; sortOrder?: number; rowVersion: number }) {
  const before = await db('core.code_value').where({ id }).first();
  if (!before) throw notFound('Code value');
  const n = await db('core.code_value').where({ id, row_version: patch.rowVersion }).update({
    name: patch.name ?? before.name, attrs: patch.attrs ? JSON.stringify(patch.attrs) : before.attrs, active: patch.active ?? before.active,
    sort_order: patch.sortOrder ?? before.sort_order, updated_by: ctx.user.id, row_version: db.raw('row_version + 1'),
  });
  if (n === 0) throw new AppError(409, 'Changed by someone else. Refresh and try again.', ErrorCode.VERSION_CONFLICT);
  await audit(db, ctx, { action: 'update', objectType: `code:${before.set_code}`, objectId: id, before, after: patch });
}

/** Reject an id that is not an active value of the given code set (e.g. a condition saved as a source of funds). */
export async function assertCodeValue(db: Db, setCode: string, id: string | null | undefined, label: string): Promise<void> {
  if (!id) return;
  const v = await db('core.code_value').where({ id, set_code: setCode, active: true }).first('id');
  if (!v) throw badRequest(`Unknown ${label}`);
}

export async function codeValueId(db: Db, setCode: string, code: string): Promise<string> {
  const v = await db('core.code_value').where({ set_code: setCode, code: code.toUpperCase(), active: true }).first('id');
  if (!v) throw badRequest(`Unknown ${setCode} code "${code}"`);
  return v.id;
}

// ── financial years and periods ────────────────────────────────────────────
export const fyCodeFor = (d: Date | string): string => {
  const dt = new Date(d);
  const y = dt.getUTCMonth() >= 6 ? dt.getUTCFullYear() : dt.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
};

export async function createFinancialYear(db: Db, ctx: Ctx, startYear: number) {
  const code = `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
  if (await db('core.financial_year').where({ code }).first()) throw conflict(`Financial year ${code} already exists`);
  const [fy] = await db('core.financial_year').insert({ code, starts_on: `${startYear}-07-01`, ends_on: `${startYear + 1}-06-30`, created_by: ctx.user.id }).returning('*');
  for (let i = 0; i < 12; i++) {
    const m = (6 + i) % 12; // Jul=6
    const y = startYear + (6 + i >= 12 ? 1 : 0);
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    await db('core.period').insert({ financial_year_id: fy.id, number: i + 1, starts_on: toDateOnly(new Date(Date.UTC(y, m, 1))), ends_on: toDateOnly(new Date(Date.UTC(y, m, last))) });
  }
  await db('core.period').insert({ financial_year_id: fy.id, number: 13, is_adjustment: true, starts_on: `${startYear + 1}-06-30`, ends_on: `${startYear + 1}-06-30` });
  await audit(db, ctx, { action: 'create', objectType: 'financial_year', objectId: fy.id, after: { code } });
  return fy;
}

export const listFinancialYears = (db: Db) => db('core.financial_year').orderBy('starts_on', 'desc');
export const listPeriods = (db: Db, fyId?: string) => db('core.period').modify((q) => fyId && q.where({ financial_year_id: fyId })).orderBy(['starts_on', 'number']);

export async function setPeriodStatus(db: Db, ctx: Ctx, id: string, status: 'open' | 'soft_closed' | 'closed', reason?: string) {
  const p = await db('core.period').where({ id }).forUpdate().first();
  if (!p) throw notFound('Period');
  if (p.status === status) return;
  if (status === 'closed') {
    // Close needs two people: whoever soft-closed cannot also close (guide §4 period close: HAMU configures, FACC approves).
    if (p.status !== 'soft_closed') throw invalidState('Soft-close the period before closing it');
    if (p.status_changed_by === ctx.user.id) throw sodViolation('A different officer must close a period you soft-closed');
  }
  if (p.status === 'closed' && status !== 'closed') {
    if (!reason) throw badRequest('A reason is required to reopen a closed period');
  }
  await db('core.period').where({ id }).update({ status, status_changed_at: db.fn.now(), status_changed_by: ctx.user.id, updated_by: ctx.user.id });
  await audit(db, ctx, { action: 'configure', objectType: 'period', objectId: id, reason, before: { status: p.status }, after: { status } });
}

export interface PeriodGuardOpts {
  /** AMU users may still post into soft-closed periods. */
  isAmu?: boolean;
}

/** Throw PERIOD_CLOSED if `date` falls in a closed (or, for non-AMU, soft-closed) period. Call inside every posting transaction. */
export async function assertPeriodOpen(db: Db, date: Date | string, opts: PeriodGuardOpts = {}): Promise<{ id: string; status: string }> {
  const d = toDateOnly(date);
  const p = await db('core.period').where('starts_on', '<=', d).andWhere('ends_on', '>=', d).where({ is_adjustment: false }).first('id', 'status', 'starts_on');
  if (!p) throw new AppError(422, `No financial period covers ${d}. Ask the Head of AMU to create the financial year.`, ErrorCode.PERIOD_CLOSED);
  if (p.status === 'closed' || (p.status === 'soft_closed' && !opts.isAmu)) {
    throw new AppError(422, `The period containing ${d} is ${p.status === 'closed' ? 'closed' : 'soft-closed (AMU only)'}. Post into the current open period with a reference to the original.`, ErrorCode.PERIOD_CLOSED);
  }
  return p;
}

/** The period a posting made now should land in (today's, or the latest open one). */
export async function currentOpenPeriod(db: Db): Promise<{ id: string; starts_on: string; ends_on: string } | undefined> {
  return db('core.period').where({ status: 'open', is_adjustment: false }).orderBy('starts_on').first();
}

// ── number series ───────────────────────────────────────────────────────────
export interface NumberVars { DEPT?: string; FY?: string; YEAR?: string | number; CLASS?: string; [k: string]: string | number | undefined }

/**
 * Next document or asset number. The counter row is incremented in the caller's transaction,
 * so the number is gap-free: a rolled-back posting gives the number back.
 *   nextNumber(trx, 'GRN', { DEPT: 'FIN', FY: '2026-27' }) -> 'GRN/FIN/2026-27/000123'
 */
export async function nextNumber(db: Db, key: string, vars: NumberVars = {}): Promise<string> {
  const f = await db('core.number_format').where({ key }).first();
  if (!f) throw new AppError(500, `Unknown number series ${key}`, ErrorCode.INTERNAL_ERROR);
  const scopeParts: string[] = [];
  for (const t of f.scope_tokens as string[]) {
    const v = vars[t];
    if (v === undefined || v === null || v === '') throw new AppError(500, `Number series ${key} needs ${t}`, ErrorCode.INTERNAL_ERROR);
    scopeParts.push(`${t}=${v}`);
  }
  const scopeKey = scopeParts.join('|') || '*';
  const r = await db.raw(
    `INSERT INTO core.number_series (key, scope_key, next_value) VALUES (?, ?, 2)
     ON CONFLICT (key, scope_key) DO UPDATE SET next_value = core.number_series.next_value + 1
     RETURNING next_value - 1 AS n`, [key, scopeKey]);
  const n = Number(r.rows[0].n);
  return (f.template as string).replace(/\{(\w+)(?::(\d+))?\}/g, (_m, token: string, pad?: string) => {
    if (token === 'SEQ') return String(n).padStart(Number(pad ?? 0), '0');
    const v = vars[token];
    if (v === undefined) throw new AppError(500, `Number series ${key} needs ${token}`, ErrorCode.INTERNAL_ERROR);
    return String(v);
  });
}

export const listNumberFormats = (db: Db) =>
  db('core.number_format as f').leftJoin('core.number_series as s', 's.key', 'f.key').groupBy('f.key').select('f.*').max({ last_scope: 's.scope_key' }).sum({ issued: db.raw('coalesce(s.next_value - 1, 0)') }).orderBy('f.key');

export async function updateNumberFormat(db: Db, ctx: Ctx, key: string, template: string) {
  if (!template.includes('{SEQ')) throw badRequest('Template must contain {SEQ:n}');
  const before = await db('core.number_format').where({ key }).first();
  if (!before) throw notFound('Number series');
  const used = await db('core.number_series').where({ key }).first();
  if (used) throw forbidden('This series has already issued numbers; the format can no longer change');
  await db('core.number_format').where({ key }).update({ template });
  await audit(db, ctx, { action: 'configure', objectType: 'number_format', objectId: key, before, after: { template } });
}

// ── holidays and exchange rates ────────────────────────────────────────────
export const listHolidays = (db: Db, year?: number) =>
  db('core.public_holiday').modify((q) => year && q.whereRaw('extract(year from on_date) = ?', [year])).orderBy('on_date');

export async function addHoliday(db: Db, ctx: Ctx, date: string, name: string) {
  await db('core.public_holiday').insert({ on_date: date, name }).onConflict('on_date').merge({ name });
  await audit(db, ctx, { action: 'configure', objectType: 'public_holiday', objectId: date, after: { name } });
}

export async function setExchangeRate(db: Db, ctx: Ctx, currency: string, date: string, rate: string) {
  await db('core.exchange_rate').insert({ currency: currency.toUpperCase(), rate_date: date, rate }).onConflict(['currency', 'rate_date']).merge({ rate });
  await audit(db, ctx, { action: 'configure', objectType: 'exchange_rate', objectId: `${currency}:${date}`, after: { rate } });
}

export async function rateFor(db: Db, currency: string, date: string): Promise<string> {
  if (currency.toUpperCase() === 'KES') return '1';
  const r = await db('core.exchange_rate').where({ currency: currency.toUpperCase() }).where('rate_date', '<=', date).orderBy('rate_date', 'desc').first('rate');
  if (!r) throw badRequest(`No exchange rate for ${currency} on or before ${date}`);
  return String(r.rate);
}
