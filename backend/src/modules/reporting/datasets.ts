import type { Knex } from 'knex';
import type { Ctx } from '../../platform/context.js';
import { can, scopeFor } from '../iam/permissions.js';

/**
 * The universal query model (guide §12.1). Every list, register, ledger and report is a DATASET
 * registered once; the same query shape then gives search, filters, date ranges, sort, grouping,
 * totals, saved views and CSV / Excel / PDF export with no per-screen code.
 *
 * Dev B / Dev C: call registerDataset() for assets, each class, stock ledger, registers ...
 */
export type ColumnType = 'text' | 'number' | 'money' | 'date' | 'datetime' | 'enum' | 'boolean' | 'relation' | 'json';
/** How a list screen filters a column: tick values, pick dates, give a from/to, type some text, or not at all. */
export type FilterKind = 'choices' | 'date' | 'range' | 'text' | 'none';

export interface ColumnDef {
  key: string;
  label: string;
  type: ColumnType;
  /** SQL expression, e.g. `u.full_name`. Never user input. */
  sql: string;
  /** Extra permission needed to see this column. */
  permission?: string;
  /** Masked for roles without `reporting.dataset.export_pii` (ID numbers, bank accounts, DOB, salaries). */
  mask?: 'pii';
  enumValues?: string[];
  filterable?: boolean;
  /** Only needed when the default from the type and key is wrong (see `filterKind`). */
  filter?: FilterKind;
  sortable?: boolean;
  groupable?: boolean;
  /** Width hint for PDF / Excel. */
  width?: number;
}

export interface DatasetDef {
  key: string;
  label: string;
  module: string;
  description?: string;
  /** SQL FROM fragment including joins, e.g. `iam.users u`. */
  from: string;
  /** The `module.object.view` permission that opens the dataset. */
  viewPermission: string;
  /** Others who may open it, e.g. whoever approves what the report lists. Not for datasets with a `scope`, which follows `viewPermission`. */
  alsoViewedBy?: string[];
  columns: ColumnDef[];
  defaultColumns: string[];
  defaultSort?: { field: string; dir: 'asc' | 'desc' }[];
  dateFields?: string[];
  /** Column keys offered as filter buttons above the list (see `mainFilters` for the default). */
  mainFilters?: string[];
  /** Columns searched by the free-text box (ILIKE + trigram). */
  searchColumns?: string[];
  /** Row primary key expression, for drill-down links. */
  pk?: string;
  /** Row link template, e.g. `/admin/users/{id}`. */
  link?: string;
  /** Apply department / store / own-record scope. Reports, exports and search all use it. */
  scope?: (qb: Knex.QueryBuilder, ctx: Ctx) => void;
  /** Rebuild state at a past date from the ledgers ("as at"). Ledger-backed datasets supply this. */
  asAt?: (qb: Knex.QueryBuilder, date: string) => void;
  /** Treasury template code, when this dataset is a register. */
  treasuryTemplate?: string;
}

const datasets = new Map<string, DatasetDef>();
export const registerDataset = (d: DatasetDef): void => void datasets.set(d.key, d);
export const getDataset = (key: string): DatasetDef | undefined => datasets.get(key);
export const listDatasets = (): DatasetDef[] => [...datasets.values()];

/** Text that is unique per record or free prose: the user types part of it instead of ticking values. */
const TYPED_KEYS = /(^|_)(no|ref|id|serial)$|^(?!class_)([a-z]+_)?code$|^ip$|description|purpose|reason|notes|specification|^title$|email|phone/;

export function filterKind(c: ColumnDef): FilterKind {
  if (c.filterable === false) return 'none';
  // personal data is never listed value by value
  if (c.mask === 'pii') return 'text';
  if (c.filter) return c.filter;
  switch (c.type) {
    case 'enum': case 'boolean': return 'choices';
    case 'date': case 'datetime': return 'date';
    case 'number': case 'money': return 'range';
    case 'text': return TYPED_KEYS.test(c.key) ? 'text' : 'choices';
    case 'json': return 'none';
    default: return 'text';
  }
}

/** The questions people ask first: which department, which kind, where, in what state, when. */
const MAIN_KEYS = [
  ['owner_dept', 'department', 'from_dept', 'to_dept'],
  ['class_code', 'category', 'category_name', 'action'],
  ['store', 'store_name'],
  ['lifecycle_status', 'status', 'state', 'run_state'],
];
const MAX_MAIN_FILTERS = 4;

export function mainFilters(d: DatasetDef): string[] {
  if (d.mainFilters) return d.mainFilters;
  const usable = d.columns.filter((c) => filterKind(c) !== 'none');
  const picked = MAIN_KEYS.map((keys) => keys.find((k) => usable.some((c) => c.key === k))).filter((k): k is string => !!k);
  const date = d.dateFields?.find((k) => usable.some((c) => c.key === k)) ?? usable.find((c) => filterKind(c) === 'date')?.key;
  // a date filter is worth more than the fourth category
  return date ? [...picked.slice(0, MAX_MAIN_FILTERS - 1), date] : picked.slice(0, MAX_MAIN_FILTERS);
}

export const canView = (d: DatasetDef, user: Ctx['user']): boolean => [d.viewPermission, ...(d.alsoViewedBy ?? [])].some((p) => can(user, p));

/** Helper for the common "department scope" rule. */
export function deptScope(column: string, permission: string) {
  return (qb: Knex.QueryBuilder, ctx: Ctx): void => {
    const s = scopeFor(ctx.user, permission);
    if (s.countyWide) return;
    if (s.departmentIds.length) qb.whereIn(column, s.departmentIds);
    else qb.whereRaw('false');
  };
}

/** Like deptScope, but a department grant also covers its sub-units (stations, stores, …). */
export function deptTreeScope(column: string, permission: string) {
  return (qb: Knex.QueryBuilder, ctx: Ctx): void => {
    const s = scopeFor(ctx.user, permission);
    if (s.countyWide) return;
    if (!s.departmentIds.length) { qb.whereRaw('false'); return; }
    qb.whereRaw(
      `${column} IN (
        WITH RECURSIVE d AS (
          SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[])
          UNION ALL
          SELECT c.id FROM core.org_unit c JOIN d ON d.id = c.parent_id
        ) SELECT id FROM d
      )`,
      [s.departmentIds],
    );
  };
}
