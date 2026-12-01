import { registerImporter } from './registry.js';
import { ASSET_CLASSES } from '../assets/assets.service.js';
import { createRate, createRevaluation } from '../valuation/valuation.service.js';
import { invalidState } from '../../platform/errors.js';

const ASSET_CLASS_VALUES = [...ASSET_CLASSES] as string[];
const DEP_METHODS = ['straight_line', 'reducing_balance', 'units_of_production', 'depletion', 'none'] as const;
const DOC_TYPES = ['RVL', 'IMP'] as const;

/**
 * Bulk importers for the valuation module.
 *
 *   DEP_RATE        — depreciation rate proposals (one per class/method/effective date)
 *   REVALUATION_LINE — revaluation / impairment lines from an external valuer's report
 */
export function registerValuationImporters(): void {
  // ── 1. Depreciation Rates ────────────────────────────────────────────────

  registerImporter({
    register: 'DEP_RATE',
    label: 'Depreciation rates',
    module: 'valuation',
    sheetNames: ['Depreciation Rates', 'Dep Rates', 'Rates', 'Useful Lives'],
    permission: 'valuation.rate.create',

    columns: [
      { key: 'class_code', label: 'Asset class', aliases: ['Class', 'Class code', 'FA class', 'Asset class'], type: 'enum', enumValues: ASSET_CLASS_VALUES, required: true },
      { key: 'method', label: 'Method', aliases: ['Depreciation method', 'Dep method', 'Method'], type: 'enum', enumValues: [...DEP_METHODS], required: true },
      { key: 'annual_rate_pct', label: 'Annual rate (%)', aliases: ['Rate', 'Annual rate', 'Rate %', 'Dep rate', 'Depreciation rate'], type: 'number' },
      { key: 'useful_life_years', label: 'Useful life (years)', aliases: ['Useful life', 'Life years', 'Years', 'Estimated life'], type: 'number' },
      { key: 'residual_pct', label: 'Residual value (%)', aliases: ['Residual', 'Residual %', 'Scrap value %', 'Residual value'], type: 'number' },
      { key: 'effective_from', label: 'Effective from', aliases: ['Effective date', 'From date', 'Start date', 'Effective from'], type: 'date', required: true },
      { key: 'notes', label: 'Notes', aliases: ['Remarks', 'Comments', 'Notes'], type: 'text' },
    ],

    async validateRow(trx, row) {
      const issues = [];

      const method = String(row.method ?? '').trim().toLowerCase();
      const annualRate = row.annual_rate_pct != null ? Number(row.annual_rate_pct) : null;
      const usefulLife = row.useful_life_years != null ? Number(row.useful_life_years) : null;
      const residual = row.residual_pct != null ? Number(row.residual_pct) : null;

      if (method !== 'none') {
        if (annualRate == null && usefulLife == null) {
          issues.push({ col: 'Annual rate (%)', severity: 'error' as const, message: 'Either annual rate (%) or useful life (years) is required for depreciable assets' });
        }
        if (annualRate != null && (annualRate <= 0 || annualRate > 100)) {
          issues.push({ col: 'Annual rate (%)', severity: 'error' as const, message: 'Annual rate must be between 0 and 100' });
        }
        if (usefulLife != null && usefulLife <= 0) {
          issues.push({ col: 'Useful life (years)', severity: 'error' as const, message: 'Useful life must be a positive number' });
        }
      }

      if (residual != null && (residual < 0 || residual >= 100)) {
        issues.push({ col: 'Residual value (%)', severity: 'error' as const, message: 'Residual value must be between 0 and 99.99' });
      }

      return issues;
    },

    async toDraft(trx, row, env) {
      const rate = await createRate(
        trx as never,
        env.ctx,
        {
          classCode: String(row.class_code).trim().toUpperCase(),
          method: String(row.method).trim().toLowerCase() as typeof DEP_METHODS[number],
          annualRatePct: row.annual_rate_pct != null ? String(row.annual_rate_pct) : null,
          usefulLifeYears: row.useful_life_years != null ? String(row.useful_life_years) : null,
          residualPct: row.residual_pct != null ? String(row.residual_pct) : '0',
          effectiveFrom: String(row.effective_from),
          notes: row.notes ? String(row.notes).trim() : `Imported from batch ${env.batch.batchNo}`,
        },
      );
      return rate.id as string;
    },

    async cancel(trx, ids) {
      const progressed = await trx('valuation.rate').whereIn('id', ids).whereNot('state', 'draft').count('id as n').first();
      if (Number(progressed?.n ?? 0) > 0) throw invalidState('Cannot cancel: some depreciation rate records have already been approved');
      await trx('valuation.rate').whereIn('id', ids).update({ state: 'cancelled' });
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Asset class', 'Yes', `One of: ${ASSET_CLASS_VALUES.join(', ')}`],
      ['Method', 'Yes', `One of: ${DEP_METHODS.join(', ')}`],
      ['Annual rate (%)', 'No*', 'Required if method is not "none". e.g. 12.5 for 12.5%'],
      ['Useful life (years)', 'No*', 'Alternative to annual rate. e.g. 8 for 8-year life'],
      ['Residual value (%)', 'No', 'Percentage of cost retained as residual value (default: 0)'],
      ['Effective from', 'Yes', 'Date from which this rate applies (YYYY-MM-DD)'],
      ['Notes', 'No', 'Any additional remarks'],
    ],
  });

  // ── 2. Revaluation / Impairment Lines ────────────────────────────────────

  registerImporter({
    register: 'REVALUATION_LINE',
    label: 'Revaluation lines',
    module: 'valuation',
    sheetNames: ['Revaluation', 'Revaluation Lines', 'Impairment', 'Valuation Report'],
    permission: 'valuation.revaluation.create',

    columns: [
      { key: 'doc_type', label: 'Type', aliases: ['Type', 'Doc type', 'RVL/IMP', 'Revaluation type'], type: 'enum', enumValues: [...DOC_TYPES], required: true },
      { key: 'valuation_date', label: 'Valuation date', aliases: ['Date', 'Valuation date', 'As at date', 'Effective date'], type: 'date', required: true },
      { key: 'asset_code', label: 'Asset code', aliases: ['Asset', 'Asset code', 'Asset no', 'Fixed asset no'], type: 'text', required: true },
      { key: 'new_value', label: 'New value (KES)', aliases: ['New value', 'Fair value', 'Revalued amount', 'Market value'], type: 'money', required: true },
      { key: 'valuer_name', label: 'Valuer name', aliases: ['Valuer', 'Valuer name', 'Appraiser'], type: 'text' },
      { key: 'valuation_basis', label: 'Valuation basis', aliases: ['Basis', 'Valuation basis', 'Methodology'], type: 'text' },
      { key: 'class_code', label: 'Asset class', aliases: ['Class', 'Asset class', 'FA class'], type: 'enum', enumValues: ASSET_CLASS_VALUES },
      { key: 'notes', label: 'Notes', aliases: ['Remarks', 'Comments', 'Notes'], type: 'text' },
    ],

    async validateRow(trx, row) {
      const issues = [];

      const assetCode = String(row.asset_code ?? '').trim().toUpperCase();
      if (assetCode) {
        const asset = await trx('assets.asset').whereRaw('UPPER(asset_no) = ?', [assetCode]).first('id', 'nbv');
        if (!asset) {
          issues.push({ col: 'Asset code', severity: 'error' as const, message: `Asset "${assetCode}" not found` });
        } else {
          const newValue = Number(row.new_value ?? 0);
          const docType = String(row.doc_type ?? '').trim().toUpperCase();
          if (newValue < 0) {
            issues.push({ col: 'New value (KES)', severity: 'error' as const, message: 'New value cannot be negative' });
          }
          if (docType === 'IMP' && newValue >= Number(asset.nbv)) {
            issues.push({ col: 'New value (KES)', severity: 'error' as const, message: `Impairment new value must be less than current NBV (${asset.nbv})` });
          }
        }
      }

      return issues;
    },

    async toDraft(trx, row, env) {
      const assetCode = String(row.asset_code).trim().toUpperCase();
      const asset = await trx('assets.asset').whereRaw('UPPER(asset_no) = ?', [assetCode]).first('id');
      if (!asset) throw new Error(`Asset "${assetCode}" not found`);

      const rev = await createRevaluation(
        trx as never,
        env.ctx,
        {
          docType: String(row.doc_type).trim().toUpperCase() as 'RVL' | 'IMP',
          assetId: asset.id as string,
          classCode: row.class_code ? String(row.class_code).trim().toUpperCase() : null,
          valuationDate: String(row.valuation_date),
          valuerName: row.valuer_name ? String(row.valuer_name).trim() : null,
          valuationBasis: row.valuation_basis ? String(row.valuation_basis).trim() : null,
          notes: row.notes ? String(row.notes).trim() : `Imported from batch ${env.batch.batchNo}`,
          lines: [{ assetId: asset.id as string, newValue: String(row.new_value) }],
        },
      );
      return rev.id as string;
    },

    async cancel(trx, ids) {
      const progressed = await trx('valuation.revaluation').whereIn('id', ids).whereNot('state', 'draft').count('id as n').first();
      if (Number(progressed?.n ?? 0) > 0) throw invalidState('Cannot cancel: some revaluation records have already been approved');
      await trx('valuation.revaluation').whereIn('id', ids).update({ state: 'cancelled' });
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Type', 'Yes', '"RVL" for revaluation upward, "IMP" for impairment (downward)'],
      ['Valuation date', 'Yes', 'Date of the valuation exercise (YYYY-MM-DD)'],
      ['Asset code', 'Yes', 'The asset register code (e.g. MV-001, BLDG-005)'],
      ['New value (KES)', 'Yes', 'Revalued/impaired amount in Kenya Shillings. For IMP must be less than current NBV'],
      ['Valuer name', 'No', 'Name of the external valuer or appraiser'],
      ['Valuation basis', 'No', 'e.g. Market value, Depreciated replacement cost'],
      ['Asset class', 'No', `Asset class code — one of: ${ASSET_CLASS_VALUES.join(', ')}`],
      ['Notes', 'No', 'Any additional remarks'],
    ],
  });
}
