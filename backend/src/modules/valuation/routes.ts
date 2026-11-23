import { z } from 'zod';
import { db } from '../../platform/db.js';
import { api } from '../../platform/http.js';
import { idParam, moneyStr, dateStr } from '../../platform/schemas.js';
import * as svc from './valuation.service.js';

const v = api('/valuation');
export const valuationRouter = v.router;

// ── depreciation rates ────────────────────────────────────────────────────────
v.get('/rates', {
  summary: 'Depreciation rates', permission: 'valuation.rate.create',
  query: z.object({ classCode: z.string().optional(), active: z.coerce.boolean().optional() }),
  handler: ({ query }) => svc.listRates(db, query),
});

v.post('/rates', {
  summary: 'Propose a depreciation rate (RTE)', permission: 'valuation.rate.create',
  body: z.object({
    classCode: z.string().trim().min(2).max(10),
    subCategoryId: z.string().uuid().optional().nullable(),
    method: z.enum(['straight_line', 'reducing_balance', 'units_of_production', 'depletion', 'none']),
    annualRatePct: moneyStr.optional().nullable(),
    usefulLifeYears: moneyStr.optional().nullable(),
    residualPct: moneyStr.optional().nullable(),
    effectiveFrom: dateStr,
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => db.transaction((trx) => svc.createRate(trx, ctx, body)),
});

// ── depreciation runs ─────────────────────────────────────────────────────────
v.get('/dep-runs', {
  summary: 'Depreciation runs', permission: 'valuation.depreciation.review',
  query: z.object({ state: z.string().optional() }),
  handler: async ({ query }) => db('valuation.dep_run').modify((q) => { if (query.state) q.where('state', query.state); }).orderBy('created_at', 'desc'),
});

v.get('/dep-runs/:id', {
  summary: 'Depreciation run detail with lines', permission: 'valuation.depreciation.review',
  params: idParam,
  handler: async ({ params }) => {
    const run = await db('valuation.dep_run').where({ id: params.id }).first();
    if (!run) return null;
    const lines = await db('valuation.dep_line as l')
      .join('assets.asset as a', 'a.id', 'l.asset_id')
      .where('l.dep_run_id', params.id)
      .select('l.*', 'a.asset_no', 'a.description', 'a.class_code', 'a.owner_unit_id');
    return { ...run, lines };
  },
});

v.post('/dep-runs', {
  summary: 'Prepare a depreciation run (DEP)', permission: 'valuation.depreciation.validate_post',
  body: z.object({ periodId: z.string().uuid() }),
  handler: ({ ctx, body }) => svc.prepareDep(db, ctx, body.periodId),
});

// ── revaluation / impairment ──────────────────────────────────────────────────
v.post('/revaluations', {
  summary: 'Create a revaluation or impairment (RVL/IMP)', permission: 'valuation.revaluation.create',
  body: z.object({
    docType: z.enum(['RVL', 'IMP']),
    assetId: z.string().uuid().optional().nullable(),
    classCode: z.string().optional().nullable(),
    subCategoryId: z.string().uuid().optional().nullable(),
    valuationDate: dateStr,
    valuerName: z.string().trim().optional().nullable(),
    valuationBasis: z.string().trim().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
    lines: z.array(z.object({ assetId: z.string().uuid(), newValue: moneyStr })).min(1),
  }),
  handler: ({ ctx, body }) => db.transaction((trx) => svc.createRevaluation(trx, ctx, body)),
});

v.get('/revaluations', {
  summary: 'Revaluations and impairments', permission: ['valuation.revaluation.create', 'valuation.revaluation.validate_post'],
  query: z.object({ docType: z.string().optional(), state: z.string().optional() }),
  handler: async ({ query }) =>
    // One row per document: lines are aggregated (a class-level document has N lines).
    db('valuation.revaluation as r').leftJoin('assets.asset as a', 'a.id', 'r.asset_id')
      .leftJoin('valuation.revaluation_line as l', 'l.revaluation_id', 'r.id')
      .modify((q) => {
        if (query.docType) q.where('r.doc_type', query.docType);
        if (query.state) q.where('r.state', query.state);
      })
      .groupBy('r.id', 'a.asset_no', 'a.description')
      .select('r.*', 'a.asset_no', 'a.description as asset_description',
        db.raw('COUNT(l.id)::int AS line_count'),
        db.raw('SUM(l.current_nbv) AS current_nbv'),
        db.raw('SUM(l.new_value) AS new_value'),
        db.raw('(SELECT i.id FROM workflow.instance i WHERE i.document_type = r.doc_type AND i.document_id = r.id ORDER BY i.created_at DESC LIMIT 1) AS workflow_instance_id'))
      .orderBy('r.created_at', 'desc'),
});
