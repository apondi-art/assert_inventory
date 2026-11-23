import { invalidState } from '../../platform/errors.js';
import type { DocumentHandler } from '../workflow/registry.js';
import { registerDocumentType } from '../workflow/registry.js';
import * as svc from './valuation.service.js';
import { dayOf } from '../../utils/conventions.js';

type Trx = Parameters<typeof svc.postRevaluation>[0];
const kes = (v: unknown) => `KES ${Number(v ?? 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** What an approver sees for a revaluation or impairment: the asset, its value now and the proposed value. */
async function describeRevaluation(trx: Trx, id: string) {
  const r = await trx('valuation.revaluation').where({ id }).first();
  if (!r) return null;
  // Value now is the asset's live NBV: postRevaluation computes the surplus from it,
  // so the approver must see the same number (a depreciation run may land in between).
  const lines = await trx('valuation.revaluation_line as l').join('assets.asset as a', 'a.id', 'l.asset_id').where('l.revaluation_id', id)
    .select('a.asset_no', 'a.description', 'a.nbv as live_nbv', 'l.current_nbv', 'l.new_value');
  return {
    documentNo: r.doc_no ?? undefined,
    details: [
      { label: 'Valuation date', value: r.valuation_date ? dayOf(r.valuation_date) : '—' },
      { label: 'Valuer', value: r.valuer_name ?? '—' },
      { label: 'Basis', value: r.valuation_basis ?? '—' },
      ...lines.flatMap((l) => {
        const now = l.live_nbv ?? l.current_nbv;
        const diff = Number(l.new_value) - Number(now);
        const label = r.doc_type === 'IMP' && diff < 0 ? 'Impairment loss' : diff >= 0 ? 'Surplus' : 'Deficit';
        return [
          { label: 'Asset', value: `${l.asset_no ?? ''} ${l.description ?? ''}`.trim() },
          { label: 'Value now', value: kes(now) },
          { label: 'Proposed value', value: kes(l.new_value) },
          { label, value: kes(Math.abs(diff)) },
        ];
      }),
      { label: 'Notes', value: r.notes ?? '—' },
    ],
  };
}

/** Asset number and description, for readable titles. */
async function assetLabel(trx: Trx, r: { asset_id?: string | null; class_code?: string | null }) {
  if (!r.asset_id) return r.class_code ?? '';
  const a = await trx('assets.asset').where({ id: r.asset_id }).first('asset_no', 'description');
  return a ? `${a.asset_no ?? ''} ${a.description ?? ''}`.trim() : r.asset_id;
}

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
    if (['in_approval', 'returned', 'rejected', 'cancelled'].includes(state)) await trx('valuation.rate').where({ id }).update({ state });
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
    if (['in_approval', 'returned', 'rejected', 'cancelled'].includes(state)) await trx('valuation.dep_run').where({ id }).update({ state });
    if (state === 'posted') await trx('valuation.dep_run').where({ id }).update({ state: 'posted', post_error: null });
  },
};

// ── RVL — Revaluation ─────────────────────────────────────────────────────────
const rvlHandler: DocumentHandler = {
  code: 'RVL', name: 'Revalue assets', module: 'valuation', permissionPrefix: 'valuation.revaluation',
  async load(trx, id) {
    const r = await trx('valuation.revaluation').where({ id }).first();
    if (!r) throw invalidState('Revaluation not found');
    if (!['draft', 'returned'].includes(r.state)) throw invalidState('Only draft or returned revaluations can be submitted');
    return {
      documentNo: r.doc_no ?? 'RVL-DRAFT',
      title: `Revaluation: ${await assetLabel(trx, r)}`,
      initiatorId: r.created_by ?? '',
      departmentId: null,
      amount: await lineTotal(trx, id),
    };
  },
  describe: (trx, id) => describeRevaluation(trx, id),
  async post(trx, snapshot, p) {
    await svc.postRevaluation(trx, snapshot.id, p.ctx);
  },
  async onState(trx, id, state) {
    if (['in_approval', 'returned', 'rejected', 'cancelled', 'reversed'].includes(state)) await trx('valuation.revaluation').where({ id }).update({ state });
    if (state === 'posted') await trx('valuation.revaluation').where({ id }).update({ state: 'posted', post_error: null });
  },
};

// ── IMP — Impairment ──────────────────────────────────────────────────────────
const impHandler: DocumentHandler = {
  code: 'IMP', name: 'Impair assets', module: 'valuation', permissionPrefix: 'valuation.revaluation',
  async load(trx, id) {
    const r = await trx('valuation.revaluation').where({ id }).first();
    if (!r) throw invalidState('Impairment not found');
    if (!['draft', 'returned'].includes(r.state)) throw invalidState('Only draft or returned impairments can be submitted');
    return {
      documentNo: r.doc_no ?? 'IMP-DRAFT',
      title: `Impairment: ${await assetLabel(trx, r)}`,
      initiatorId: r.created_by ?? '',
      departmentId: null,
      amount: await lineTotal(trx, id),
    };
  },
  describe: (trx, id) => describeRevaluation(trx, id),
  async post(trx, snapshot, p) {
    await svc.postRevaluation(trx, snapshot.id, p.ctx);
  },
  async onState(trx, id, state) {
    if (['in_approval', 'returned', 'rejected', 'cancelled', 'reversed'].includes(state)) await trx('valuation.revaluation').where({ id }).update({ state });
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
