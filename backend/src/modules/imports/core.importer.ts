import { registerImporter } from './registry.js';
import { createOrgUnit, setExchangeRate, ALLOWED_PARENTS } from '../core/core.service.js';
import type { OrgKind } from '../core/core.service.js';
import { badRequest } from '../../platform/errors.js';

const ORG_KINDS = ['county', 'department', 'municipality', 'directorate', 'subcounty', 'ward', 'station', 'building', 'room', 'store'] as const;

/**
 * Bulk importers for core master data.
 *
 *   ORG_UNIT      — organisational hierarchy (departments, directorates, wards, etc.)
 *   EXCHANGE_RATE — daily currency rates to KES
 */
export function registerCoreImporters(): void {
  // ── 1. Organisation Units ────────────────────────────────────────────────

  registerImporter({
    register: 'ORG_UNIT',
    label: 'Organisation units',
    module: 'core',
    sheetNames: ['Org Units', 'Organisation', 'Organization', 'Departments', 'Org Structure', 'Org Chart'],
    permission: 'core.org.create',

    columns: [
      { key: 'kind', label: 'Kind', aliases: ['Kind', 'Type', 'Unit type', 'Level'], type: 'enum', enumValues: [...ORG_KINDS], required: true },
      { key: 'code', label: 'Code', aliases: ['Code', 'Unit code', 'Dept code', 'Org code'], type: 'text', required: true, unique: true },
      { key: 'name', label: 'Name', aliases: ['Name', 'Unit name', 'Department name', 'Description'], type: 'text', required: true },
      { key: 'parent_code', label: 'Parent code', aliases: ['Parent', 'Parent code', 'Belongs to', 'Under'], type: 'text' },
      { key: 'unit_type', label: 'Unit type', aliases: ['Unit type', 'Sub-type', 'Classification'], type: 'text' },
      { key: 'effective_from', label: 'Effective from', aliases: ['Effective date', 'From date', 'Start date'], type: 'date' },
    ],

    async validateRow(trx, row, env) {
      const issues = [];

      const code = String(row.code ?? '').trim().toUpperCase();
      const kind = String(row.kind ?? '').trim().toLowerCase();

      if (code && kind) {
        const existing = await trx('core.org_unit').whereRaw('UPPER(code) = ? AND kind = ?', [code, kind]).first('id');
        const inBatch = env.batchValues.get('ORG_UNIT.code')?.has(code.toLowerCase());
        if (existing && !inBatch) {
          issues.push({ col: 'Code', severity: 'error' as const, message: `Org unit with kind "${kind}" and code "${code}" already exists` });
        }
      }

      if (String(row.name ?? '').trim().length < 2) {
        issues.push({ col: 'Name', severity: 'error' as const, message: 'Name is too short (minimum 2 characters)' });
      }

      const parentCode = row.parent_code ? String(row.parent_code).trim().toUpperCase() : null;
      if (parentCode) {
        const parentInDb = await trx('core.org_unit').whereRaw('UPPER(code) = ?', [parentCode]).first('id', 'kind');
        const inBatch = env.batchValues.get('ORG_UNIT.code')?.has(parentCode.toLowerCase());
        if (!parentInDb && !inBatch) {
          issues.push({
            col: 'Parent code',
            severity: 'error' as const,
            message: `Parent unit "${parentCode}" not found — add it earlier in this sheet (parent rows must come before child rows)`,
          });
        } else if (parentInDb && kind) {
          const parentKind = parentInDb.kind as OrgKind;
          if (!ALLOWED_PARENTS[kind as OrgKind]?.includes(parentKind)) {
            issues.push({
              col: 'Parent code',
              severity: 'error' as const,
              message: `A ${kind} cannot sit under a ${parentKind}. Allowed parents: ${(ALLOWED_PARENTS[kind as OrgKind] ?? []).filter(Boolean).join(', ') || 'none'}`,
            });
          }
        }
      }

      return issues;
    },

    async toDraft(trx, row, env) {
      const parentCode = row.parent_code ? String(row.parent_code).trim().toUpperCase() : null;
      let parentId: string | null = null;
      if (parentCode) {
        const parent = await trx('core.org_unit').whereRaw('UPPER(code) = ?', [parentCode]).first('id', 'kind');
        if (!parent) throw new Error(`Parent unit "${parentCode}" not found`);
        parentId = parent.id as string;
        // Re-run the parent-kind check here so that same-file parents (which are
        // not in the DB during validateRow) are caught at save time too.
        const myKind = String(row.kind).trim().toLowerCase() as OrgKind;
        const parentKind = parent.kind as OrgKind;
        if (!ALLOWED_PARENTS[myKind]?.includes(parentKind)) {
          throw badRequest(
            `A ${myKind} cannot sit under a ${parentKind}. Allowed parents: ${(ALLOWED_PARENTS[myKind] ?? []).filter(Boolean).join(', ') || 'none'}`,
          );
        }
      }

      const unit = await createOrgUnit(
        trx as never,
        env.ctx,
        {
          kind: String(row.kind).trim().toLowerCase() as typeof ORG_KINDS[number],
          parentId,
          code: String(row.code).trim().toUpperCase(),
          name: String(row.name).trim(),
          unitType: row.unit_type ? String(row.unit_type).trim() : undefined,
        },
      );
      return unit.id as string;
    },

    async cancel(trx, ids) {
      await trx('core.org_unit').whereIn('id', ids).update({ active: false });
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Kind', 'Yes', `One of: ${ORG_KINDS.join(', ')}`],
      ['Code', 'Yes', 'Unique code for this unit (e.g. FIN, HLT-GEN, ENV-WARD-01)'],
      ['Name', 'Yes', 'Full name of the unit (e.g. Finance Department, Health General Directorate)'],
      ['Parent code', 'No', 'Code of the parent unit. Parent rows must appear BEFORE their children in the sheet'],
      ['Unit type', 'No', 'Optional sub-classification (e.g. Revenue, Expenditure)'],
      ['Effective from', 'No', 'Date the unit becomes active (YYYY-MM-DD, defaults to today)'],
    ],
  });

  // ── 2. Exchange Rates ────────────────────────────────────────────────────

  registerImporter({
    register: 'EXCHANGE_RATE',
    label: 'Exchange rates',
    module: 'core',
    sheetNames: ['Exchange Rates', 'Forex Rates', 'Currency Rates', 'FX Rates'],
    permission: 'core.code_table.configure',

    columns: [
      { key: 'currency', label: 'Currency', aliases: ['Currency', 'CCY', 'ISO code', 'Currency code'], type: 'text', required: true },
      { key: 'rate_date', label: 'Rate date', aliases: ['Date', 'Rate date', 'Effective date', 'As at date'], type: 'date', required: true },
      { key: 'rate', label: 'Rate to KES', aliases: ['Rate', 'Exchange rate', 'Rate to KES', 'KES rate'], type: 'number', required: true },
      { key: 'source', label: 'Source', aliases: ['Source', 'Provider', 'Rate source'], type: 'text' },
    ],

    async validateRow(trx, row) {
      const issues = [];

      const currency = String(row.currency ?? '').trim().toUpperCase();
      if (currency.length !== 3) {
        issues.push({ col: 'Currency', severity: 'error' as const, message: 'Currency must be a 3-letter ISO code (e.g. USD, EUR, GBP)' });
      }

      const rate = Number(row.rate ?? 0);
      if (rate <= 0) {
        issues.push({ col: 'Rate to KES', severity: 'error' as const, message: 'Exchange rate must be greater than zero' });
      }

      if (currency && row.rate_date) {
        const existing = await trx('core.exchange_rate')
          .where({ currency, rate_date: String(row.rate_date) })
          .first('currency');
        if (existing) {
          issues.push({ col: 'Rate date', severity: 'warning' as const, message: `Rate for ${currency} on ${row.rate_date} already exists and will be overwritten` });
        }
      }

      return issues;
    },

    async toDraft(trx, row, env) {
      const currency = String(row.currency).trim().toUpperCase();
      await setExchangeRate(
        trx as never,
        env.ctx,
        currency,
        String(row.rate_date),
        String(row.rate),
      );
      // setExchangeRate does upsert — return the uuid id column added in migration 20270113_1000
      const record = await trx('core.exchange_rate')
        .where({ currency, rate_date: String(row.rate_date) })
        .first('id');
      return record.id as string;
    },

    async cancel(trx, ids) {
      // Exchange rates have no soft-delete — delete the rows directly by their uuid
      await trx('core.exchange_rate').whereIn('id', ids).delete();
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Currency', 'Yes', '3-letter ISO currency code (e.g. USD, EUR, GBP, UGX)'],
      ['Rate date', 'Yes', 'Date the rate applies (YYYY-MM-DD)'],
      ['Rate to KES', 'Yes', 'Number of Kenya Shillings per 1 unit of foreign currency (must be positive)'],
      ['Source', 'No', 'Rate provider (e.g. CBK, Reuters, XE)'],
    ],
  });
}
