import { invalidState } from '../../platform/errors.js';
import type { DocumentHandler } from '../workflow/registry.js';
import { registerDocumentType } from '../workflow/registry.js';
import * as svc from './valuation.service.js';

// ── RTE — Depreciation rate ───────────────────────────────────────────────────
const rteHandler: DocumentHandler = {
  code: 'RTE', name: 'Set depreciation rates and useful lives', module: 'valuation', permissionPrefix: 'valuation.rate',
  async load(trx, id) {
    const r = await trx('valuation.rate').where({ id }).first();
    if (!r) throw invalidState('Rate not found');
    return {
      documentNo: r.doc_no ?? 'RTE-DRAFT',
      title: `Depreciation rate: ${r.class_code} — ${r.method} ${r.annual_rate_pct ?? ''}%`,
      initiatorId: r.created_by ?? '',
      departmentId: null,
    };
  },
  async post(trx, snapshot, p) {
    await svc.postRate(trx, snapshot.id, p.ctx);
  },
  async onState(trx, id, state) {
    if (['returned','rejected','cancelled'].includes(state)) await trx('valuation.rate').where({ id }).update({ state });
    if (state === 'posted') await trx('valuation.rate').where({ id }).update({ state: 'posted', post_error: null });
  },
};

// ── DEP — Monthly depreciation run ───────────────────────────────────────────
const depHandler: DocumentHandler = {
  code: 'DEP', name: 'Monthly depreciation run', module: 'valuation', permissionPrefix: 'valuation.depreciation',
  async load(trx, id) {
    const r = await trx('valuation.dep_run').where({ id }).first();
    if (!r) throw invalidState('Depreciation run not found');
    return {
      documentNo: r.doc_no ?? 'DEP-DRAFT',
      title: `Depreciation run — ${r.period_id}`,
      initiatorId: r.created_by ?? '',
      departmentId: null,
    };
  },
  async post(trx, snapshot, p) {
    await svc.postDep(trx, snapshot.id, p.ctx);
  },
  async onState(trx, id, state) {
    if (['returned','rejected','cancelled'].includes(state)) await trx('valuation.dep_run').where({ id }).update({ state });
    if (state === 'posted') await trx('valuation.dep_run').where({ id }).update({ state: 'posted', post_error: null });
  },
};

// ── RVL — Revaluation ─────────────────────────────────────────────────────────
const rvlHandler: DocumentHandler = {
  code: 'RVL', name: 'Revalue assets', module: 'valuation', permissionPrefix: 'valuation.revaluation',
  async load(trx, id) {
    const r = await trx('valuation.revaluation').where({ id }).first();
    if (!r) throw invalidState('Revaluation not found');
    return {
      documentNo: r.doc_no ?? 'RVL-DRAFT',
      title: `Revaluation: ${r.class_code ?? r.asset_id}`,
      initiatorId: r.created_by ?? '',
      departmentId: null,
      amount: await lineTotal(trx, id),
    };
  },
  async post(trx, snapshot, p) {
    await svc.postRevaluation(trx, snapshot.id, p.ctx);
  },
  async onState(trx, id, state) {
    if (['returned','rejected','cancelled'].includes(state)) await trx('valuation.revaluation').where({ id }).update({ state });
    if (state === 'posted') await trx('valuation.revaluation').where({ id }).update({ state: 'posted', post_error: null });
  },
};

// ── IMP — Impairment ──────────────────────────────────────────────────────────
const impHandler: DocumentHandler = {
  code: 'IMP', name: 'Impair assets', module: 'valuation', permissionPrefix: 'valuation.revaluation',
  async load(trx, id) {
    const r = await trx('valuation.revaluation').where({ id }).first();
    if (!r) throw invalidState('Impairment not found');
    return {
      documentNo: r.doc_no ?? 'IMP-DRAFT',
      title: `Impairment: ${r.class_code ?? r.asset_id}`,
      initiatorId: r.created_by ?? '',
      departmentId: null,
      amount: await lineTotal(trx, id),
    };
  },
  async post(trx, snapshot, p) {
    await svc.postRevaluation(trx, snapshot.id, p.ctx);
  },
  async onState(trx, id, state) {
    if (['returned','rejected','cancelled'].includes(state)) await trx('valuation.revaluation').where({ id }).update({ state });
    if (state === 'posted') await trx('valuation.revaluation').where({ id }).update({ state: 'posted', post_error: null });
  },
};

async function lineTotal(trx: Parameters<typeof svc.postRevaluation>[0], revId: string): Promise<string> {
  const r = await trx('valuation.revaluation_line').where({ revaluation_id: revId }).sum('new_value as t').first();
  return String(r?.t ?? '0');
}

export function registerValuationHandlers(): void {
  for (const h of [rteHandler, depHandler, rvlHandler, impHandler]) {
    registerDocumentType(h);
  }
}
