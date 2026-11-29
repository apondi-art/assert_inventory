import type { Ctx } from '../../platform/context.js';
import type { Db } from '../../platform/db.js';
import { badRequest, notFound } from '../../platform/errors.js';
import { ROLE_CODES } from '../../contracts/roles.js';
import { toDateOnly } from '../../utils/conventions.js';
import { audit } from '../audit/audit.service.js';
import { getDataset, listDatasets } from './datasets.js';

/**
 * Download rules are the exceptions to "every download is approved". A request is released at once
 * when one active rule covers all of it. Every list on a rule that is left empty means "any".
 */
export interface RuleRow {
  id: string; name: string; reason: string; roles: string[]; users: string[]; departments: string[]; datasets: string[]; modules: string[]; formats: string[];
  max_rows: number | null; include_personal_data: boolean; starts_on: string | Date | null; ends_on: string | Date | null; active: boolean;
}

/** What a rule is matched against. */
export interface RequestFacts {
  userId: string; roles: string[]; departmentIds: string[]; dataset: string; module: string; format: string; rows: number; personalData: boolean;
}

export function ruleCovers(r: RuleRow, f: RequestFacts, today: string): boolean {
  const day = (v: string | Date) => (v instanceof Date ? toDateOnly(v) : v.slice(0, 10));
  const any = (allowed: string[], have: string[]) => !allowed.length || have.some((h) => allowed.includes(h));
  if (!r.active) return false;
  if (r.starts_on && day(r.starts_on) > today) return false;
  if (r.ends_on && day(r.ends_on) < today) return false;
  if (!any(r.roles, f.roles) || !any(r.users, [f.userId]) || !any(r.departments, f.departmentIds) || !any(r.formats, [f.format])) return false;
  // reports and whole categories add up: either list may name this report
  if ((r.datasets.length || r.modules.length) && !r.datasets.includes(f.dataset) && !r.modules.includes(f.module)) return false;
  if (r.max_rows !== null && f.rows > r.max_rows) return false;
  if (f.personalData && !r.include_personal_data) return false;
  return true;
}

/** The first active rule (oldest wins, so the answer is stable) that releases this request. */
export async function findRule(db: Db, f: RequestFacts): Promise<RuleRow | null> {
  // dates are County dates (EAT)
  const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
  const rules: RuleRow[] = await db('reporting.download_rule').where({ active: true }).orderBy(['created_at', 'id']);
  return rules.find((r) => ruleCovers(r, f, today)) ?? null;
}

export interface RuleInput {
  name: string; reason: string; roles?: string[]; users?: string[]; departments?: string[]; datasets?: string[]; modules?: string[]; formats?: string[];
  maxRows?: number | null; includePersonalData?: boolean; startsOn?: string | null; endsOn?: string | null; active?: boolean;
}

const view = (r: RuleRow & Record<string, unknown>) => ({
  id: r.id, name: r.name, reason: r.reason, roles: r.roles, users: r.users, departments: r.departments, datasets: r.datasets, modules: r.modules, formats: r.formats,
  maxRows: r.max_rows, includePersonalData: r.include_personal_data,
  startsOn: r.starts_on ? toDateOnly(new Date(r.starts_on)) : null, endsOn: r.ends_on ? toDateOnly(new Date(r.ends_on)) : null, active: r.active,
});

function columns(input: Partial<RuleInput>) {
  for (const r of input.roles ?? []) if (!ROLE_CODES.includes(r as never)) throw badRequest(`Unknown role ${r}`);
  for (const d of input.datasets ?? []) if (!getDataset(d)) throw badRequest(`Unknown report ${d}`);
  const modules = new Set(listDatasets().map((d) => d.module));
  for (const m of input.modules ?? []) if (!modules.has(m)) throw badRequest(`Unknown report category ${m}`);
  const pg = (v: string[], type: 'text' | 'uuid') => ({ v, type });
  const map: Record<string, unknown> = {
    name: input.name, reason: input.reason,
    roles: input.roles && pg(input.roles, 'text'), users: input.users && pg(input.users, 'uuid'), departments: input.departments && pg(input.departments, 'uuid'),
    datasets: input.datasets && pg(input.datasets, 'text'), modules: input.modules && pg(input.modules, 'text'), formats: input.formats && pg(input.formats, 'text'),
    max_rows: input.maxRows, include_personal_data: input.includePersonalData, starts_on: input.startsOn, ends_on: input.endsOn, active: input.active,
  };
  return Object.fromEntries(Object.entries(map).filter(([, v]) => v !== undefined));
}

/** node-postgres sends a JS array as a Postgres array, which is what these columns are. */
const values = (cols: Record<string, unknown>) => Object.fromEntries(Object.entries(cols).map(([k, v]) => [k, v && typeof v === 'object' && 'type' in (v as object) ? (v as { v: string[] }).v : v]));

const checkDates = (from: unknown, to: unknown) => { if (from && to && String(from) > String(to)) throw badRequest('The rule ends before it starts'); };

export const listRules = async (db: Db) => (await db('reporting.download_rule').orderBy([{ column: 'active', order: 'desc' }, { column: 'name' }])).map(view);

export async function createRule(db: Db, ctx: Ctx, input: RuleInput) {
  checkDates(input.startsOn, input.endsOn);
  const [row] = await db('reporting.download_rule').insert({ ...values(columns(input)), created_by: ctx.user.id, updated_by: ctx.user.id }).returning('*');
  await audit(db, ctx, { action: 'configure', objectType: 'download_rule', objectId: row.id, reason: input.reason, after: view(row) });
  return view(row);
}

export async function updateRule(db: Db, ctx: Ctx, id: string, patch: Partial<RuleInput>) {
  const before = await db('reporting.download_rule').where({ id }).forUpdate().first();
  if (!before) throw notFound('Download rule');
  const cur = view(before);
  checkDates(patch.startsOn === undefined ? cur.startsOn : patch.startsOn, patch.endsOn === undefined ? cur.endsOn : patch.endsOn);
  const [row] = await db('reporting.download_rule').where({ id }).update({ ...values(columns(patch)), updated_by: ctx.user.id, updated_at: db.fn.now() }).returning('*');
  await audit(db, ctx, { action: 'configure', objectType: 'download_rule', objectId: id, reason: row.reason, before: cur, after: view(row) });
  return view(row);
}
