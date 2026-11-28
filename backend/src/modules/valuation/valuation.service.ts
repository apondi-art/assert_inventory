import type { Db, Trx } from '../../platform/db.js';
import type { Ctx } from '../../platform/context.js';
import { AppError, ErrorCode, badRequest, conflict, notFound } from '../../platform/errors.js';
import { audit } from '../audit/audit.service.js';
import { currentOpenPeriod } from '../core/core.service.js';
import { NON_DEPRECIABLE } from '../assets/assets.service.js';
import type { AssetClass } from '../assets/assets.service.js';
import { D } from '../../utils/conventions.js';

// ── depreciation rates (RTE) ──────────────────────────────────────────────────
export interface RateInput {
  classCode: string;
  subCategoryId?: string | null;
  method: 'straight_line' | 'reducing_balance' | 'units_of_production' | 'depletion' | 'none';
  annualRatePct?: string | null;
  usefulLifeYears?: string | null;
  residualPct?: string | null;
  effectiveFrom: string;
  notes?: string | null;
}

export async function createRate(db: Db, ctx: Ctx, input: RateInput) {
  if (NON_DEPRECIABLE.has(input.classCode as AssetClass)) throw badRequest(`${input.classCode} assets do not depreciate`);
  const [rate] = await db('valuation.rate').insert({
    state: 'draft', class_code: input.classCode, sub_category_id: input.subCategoryId ?? null,
    method: input.method, annual_rate_pct: input.annualRatePct ?? null,
    useful_life_years: input.usefulLifeYears ?? null, residual_pct: input.residualPct ?? '0',
    effective_from: input.effectiveFrom, notes: input.notes ?? null, created_by: ctx.user.id,
  }).returning('*');
  await audit(db, ctx, { action: 'create', objectType: 'dep_rate', objectId: rate.id, after: rate });
  return rate;
}

export async function listRates(db: Db, filter: { classCode?: string; active?: boolean } = {}) {
  return db('valuation.rate').modify((q) => {
    if (filter.classCode) q.where('class_code', filter.classCode);
    if (filter.active) q.where('state', 'posted').whereNull('effective_to');
  }).orderBy([{ column: 'class_code' }, { column: 'effective_from', order: 'desc' }]);
}

/** Find the current posted rate for an asset class (and optional sub-category). */
export async function effectiveRate(db: Db, classCode: string, subCategoryId: string | null | undefined, asOf: Date): Promise<{ method: string; annual_rate_pct: string; useful_life_years: string; residual_pct: string } | null> {
  const dateStr = asOf.toISOString().slice(0, 10);
  // sub-category-specific rate wins over class-level rate
  const r = await db('valuation.rate')
    .where('state', 'posted')
    .where('effective_from', '<=', dateStr)
    .andWhere((q) => q.whereNull('effective_to').orWhere('effective_to', '>', dateStr))
    .modify((q) => {
      if (subCategoryId) {
        q.where((inner) => inner.where({ sub_category_id: subCategoryId }).orWhereNull('sub_category_id'));
      } else {
        q.whereNull('sub_category_id');
      }
      q.where('class_code', classCode);
    })
    .orderBy([{ column: 'sub_category_id', order: 'desc' }, { column: 'effective_from', order: 'desc' }])
    .first();
  return r ?? null;
}

export async function postRate(trx: Trx, rateId: string, ctx: Ctx): Promise<void> {
  const rate = await trx('valuation.rate').where({ id: rateId }).forUpdate().first();
  if (!rate) throw notFound('Rate');
  // Close any overlapping active rate for the same class/subcategory
  await trx('valuation.rate')
    .where({ state: 'posted', class_code: rate.class_code })
    .modify((q) => {
      if (rate.sub_category_id) q.where('sub_category_id', rate.sub_category_id); else q.whereNull('sub_category_id');
    })
    .whereNull('effective_to')
    .where('id', '!=', rateId)
    .update({ effective_to: rate.effective_from });

  await trx('valuation.rate').where({ id: rateId }).update({
    state: 'posted', updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
  });
}

// ── depreciation run (DEP) ────────────────────────────────────────────────────
/**
 * Calculate depreciation charge for one asset for one month.
 * Returns null if the asset is non-depreciable or has no rate.
 */
function calcMonthlyCharge(nbv: number, cost: number, residualPct: number, annualRatePct: number, method: string): number {
  const residual = cost * (residualPct / 100);
  const depreciable = Math.max(0, nbv - residual);
  if (depreciable <= 0) return 0;
  if (method === 'straight_line') {
    return D(annualRatePct).div(100).div(12).mul(cost).toDP(2).toNumber();
  }
  if (method === 'reducing_balance') {
    return D(annualRatePct).div(100).div(12).mul(nbv).toDP(2).toNumber();
  }
  return 0; // units_of_production and depletion require quantity data (Dev C)
}

export async function prepareDep(db: Db, ctx: Ctx, periodId: string) {
  const existing = await db('valuation.dep_run').where({ period_id: periodId }).whereNot('state', 'cancelled').first();
  if (existing) throw conflict('A depreciation run already exists for this period');

  const assets = await db('assets.asset')
    .whereNotIn('lifecycle_status', ['disposed', 'written_off', 'draft'])
    .whereNotIn('class_code', [...NON_DEPRECIABLE]);

  const [run] = await db('valuation.dep_run').insert({
    state: 'draft', period_id: periodId, asset_count: 0, total_charge: 0, created_by: ctx.user.id,
  }).returning('*');

  let total = 0;
  const lines: object[] = [];
  const now = new Date();

  for (const asset of assets) {
    const rate = await effectiveRate(db, asset.class_code, asset.sub_category_id, now);
    if (!rate) continue;
    const charge = calcMonthlyCharge(
      Number(asset.nbv), Number(asset.acquisition_cost),
      Number(rate.residual_pct), Number(rate.annual_rate_pct), rate.method,
    );
    if (charge <= 0) continue;
    total += charge;
    lines.push({
      dep_run_id: run.id, asset_id: asset.id, rate_id: null,
      method: rate.method, opening_nbv: asset.nbv, charge, closing_nbv: Number(asset.nbv) - charge,
    });
  }

  if (lines.length) await db('valuation.dep_line').insert(lines);
  await db('valuation.dep_run').where({ id: run.id }).update({ asset_count: lines.length, total_charge: total });

  await audit(db, ctx, { action: 'create', objectType: 'dep_run', objectId: run.id, after: { period_id: periodId, asset_count: lines.length, total_charge: total } });
  return run.id;
}

export async function postDep(trx: Trx, runId: string, ctx: Ctx): Promise<void> {
  const run = await trx('valuation.dep_run').where({ id: runId }).forUpdate().first();
  if (!run) throw notFound('Depreciation run');
  const period = await currentOpenPeriod(trx);
  if (!period) throw new AppError(409, 'No open period', ErrorCode.PERIOD_CLOSED);
  const lines = await trx('valuation.dep_line').where({ dep_run_id: runId });

  for (const line of lines) {
    const asset = await trx('assets.asset').where({ id: line.asset_id }).forUpdate().first();
    if (!asset) continue;
    const newAccDep = Number(asset.accumulated_dep) + Number(line.charge);
    const newNbv = Number(line.closing_nbv);
    await trx('assets.asset').where({ id: asset.id }).update({
      accumulated_dep: newAccDep, nbv: newNbv, updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
    });
    await trx('assets.asset_ledger').insert({
      asset_id: asset.id, event: 'depreciation', tx_type: 'DEP', tx_id: runId,
      period_id: run.period_id, dep_charge: line.charge,
      opening_nbv: line.opening_nbv, closing_nbv: line.closing_nbv,
      posted_at: trx.raw('now()'), posted_by: ctx.user.id,
    });
  }
  await trx('valuation.dep_run').where({ id: runId }).update({
    state: 'posted', updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
  });
}

// ── revaluation / impairment (RVL / IMP) ──────────────────────────────────────
export interface RevaluationInput {
  docType: 'RVL' | 'IMP';
  assetId?: string | null;
  classCode?: string | null;
  subCategoryId?: string | null;
  valuationDate: string;
  valuerName?: string | null;
  valuationBasis?: string | null;
  notes?: string | null;
  lines: { assetId: string; newValue: string }[];
}

export async function createRevaluation(db: Db, ctx: Ctx, input: RevaluationInput) {
  if (!input.assetId && !input.classCode) throw badRequest('Either assetId or classCode is required');
  const [rev] = await db('valuation.revaluation').insert({
    doc_type: input.docType, state: 'draft',
    asset_id: input.assetId ?? null, class_code: input.classCode ?? null,
    sub_category_id: input.subCategoryId ?? null,
    valuation_date: input.valuationDate,
    valuer_name: input.valuerName ?? null, valuation_basis: input.valuationBasis ?? null,
    notes: input.notes ?? null, created_by: ctx.user.id,
  }).returning('*');

  if (input.lines.length) {
    // Enrich lines with current NBV from assets
    const enriched = await Promise.all(input.lines.map(async (l) => {
      const asset = await db('assets.asset').where({ id: l.assetId }).first('nbv');
      if (!asset) throw notFound('Asset');
      const current = Number(asset.nbv);
      const next = Number(l.newValue);
      if (!Number.isFinite(next) || next < 0) throw badRequest('New value must be zero or more');
      if (input.docType === 'IMP' && next >= current) throw badRequest('An impairment must lower the value: the new value must be below the value now');
      return { revaluation_id: rev.id, asset_id: l.assetId, current_nbv: asset.nbv, new_value: l.newValue };
    }));
    await db('valuation.revaluation_line').insert(enriched);
  }

  await audit(db, ctx, { action: 'create', objectType: 'revaluation', objectId: rev.id, after: rev });
  return rev;
}

export async function postRevaluation(trx: Trx, revId: string, ctx: Ctx): Promise<void> {
  const period = await currentOpenPeriod(trx);
  if (!period) throw new AppError(409, 'No open period', ErrorCode.PERIOD_CLOSED);
  const rev = await trx('valuation.revaluation').where({ id: revId }).forUpdate().first();
  if (!rev) throw notFound('Revaluation');
  const lines = await trx('valuation.revaluation_line').where({ revaluation_id: revId });

  for (const line of lines) {
    const asset = await trx('assets.asset').where({ id: line.asset_id }).forUpdate().first();
    if (!asset) continue;
    const surplusDeficit = Number(line.new_value) - Number(asset.nbv);
    await trx('assets.asset').where({ id: asset.id }).update({
      nbv: line.new_value,
      acquisition_cost: rev.doc_type === 'RVL' ? trx.raw('acquisition_cost + ?', [surplusDeficit > 0 ? surplusDeficit : 0]) : asset.acquisition_cost,
      updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
    });
    await trx('assets.asset_ledger').insert({
      asset_id: asset.id,
      event: rev.doc_type === 'RVL' ? 'revaluation' : 'impairment',
      tx_type: rev.doc_type, tx_id: revId, period_id: period.id,
      debit: surplusDeficit > 0 ? surplusDeficit : 0,
      credit: surplusDeficit < 0 ? Math.abs(surplusDeficit) : 0,
      opening_nbv: asset.nbv, closing_nbv: line.new_value,
      posted_at: trx.raw('now()'), posted_by: ctx.user.id,
    });
  }
  await trx('valuation.revaluation').where({ id: revId }).update({
    state: 'posted', updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
  });
}
