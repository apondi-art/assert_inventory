import type { Knex } from 'knex';
import type { Ctx } from '../../platform/context.js';
import { scopeFor } from '../iam/permissions.js';

/**
 * The universal query model (guide §12.1). Every list, register, ledger and report is a DATASET
 * registered once; the same query shape then gives search, filters, date ranges, sort, grouping,
 * totals, saved views and CSV / Excel / PDF export with no per-screen code.
 *
 * Dev B / Dev C: call registerDataset() for assets, each class, stock ledger, registers ...
 */
export type ColumnType = 'text' | 'number' | 'money' | 'date' | 'datetime' | 'enum' | 'boolean' | 'relation' | 'json';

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
  columns: ColumnDef[];
  defaultColumns: string[];
  defaultSort?: { field: string; dir: 'asc' | 'desc' }[];
  dateFields?: string[];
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
