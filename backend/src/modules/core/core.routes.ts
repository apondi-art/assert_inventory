import { z } from 'zod';
import { db } from '../../platform/db.js';
import { api } from '../../platform/http.js';
import { dateStr, idParam } from '../../platform/schemas.js';
import * as core from './core.service.js';

const c = api('/core');
export const coreRouter = c.router;

// ── organisation tree ──
c.get('/org', {
  summary: 'Organisation units', permission: 'core.org.view',
  query: z.object({ kind: z.enum(core.ORG_KINDS).optional(), parentId: z.string().uuid().optional(), includeInactive: z.coerce.boolean().optional() }),
  handler: ({ query }) => core.listOrg(db, query),
});
c.post('/org', {
  summary: 'Create an organisation unit', permission: 'core.org.create',
  body: z.object({ kind: z.enum(core.ORG_KINDS), parentId: z.string().uuid().nullable().optional(), code: z.string().trim().min(2).max(20), name: z.string().trim().min(2), unitType: z.string().optional(), isMainStore: z.boolean().optional() }),
  handler: ({ ctx, body }) => db.transaction((trx) => core.createOrgUnit(trx, ctx, body)),
});
c.patch('/org/:id', {
  summary: 'Update an organisation unit', permission: 'core.org.configure', params: idParam, status: 204,
  body: z.object({ name: z.string().trim().min(2).optional(), unitType: z.string().nullable().optional(), active: z.boolean().optional(), parentId: z.string().uuid().nullable().optional(), rowVersion: z.number().int() }),
  handler: async ({ ctx, params, body }) => { await db.transaction((trx) => core.updateOrgUnit(trx, ctx, params.id, body)); },
});

// ── code tables ──
c.get('/codes', { summary: 'Code tables', permission: 'core.code_table.view', handler: () => core.listCodeSets(db) });
c.get('/codes/:set', {
  summary: 'Values of a code table', permission: 'core.code_table.view', params: z.object({ set: z.string() }),
  query: z.object({ includeInactive: z.coerce.boolean().optional(), q: z.string().optional() }),
  handler: ({ params, query }) => core.listCodeValues(db, params.set, query),
});
c.post('/codes/:set', {
  summary: 'Add a value to a code table', permission: 'core.code_table.create', params: z.object({ set: z.string() }),
  body: z.object({ code: z.string().trim().min(1).max(40), name: z.string().trim().min(1), attrs: z.record(z.string(), z.unknown()).optional(), parentId: z.string().uuid().nullable().optional(), sortOrder: z.number().int().optional() }),
  handler: ({ ctx, params, body }) => db.transaction((trx) => core.createCodeValue(trx, ctx, params.set, body)),
});
c.patch('/codes/values/:id', {
  summary: 'Update or deactivate a code value', permission: 'core.code_table.configure', params: idParam, status: 204,
  body: z.object({ name: z.string().trim().min(1).optional(), attrs: z.record(z.string(), z.unknown()).optional(), active: z.boolean().optional(), sortOrder: z.number().int().optional(), rowVersion: z.number().int() }),
  handler: async ({ ctx, params, body }) => { await db.transaction((trx) => core.updateCodeValue(trx, ctx, params.id, body)); },
});

// ── financial years and periods ──
c.get('/financial-years', { summary: 'Financial years', permission: 'core.period.view', handler: () => core.listFinancialYears(db) });
c.post('/financial-years', {
  summary: 'Create a financial year with its 12 periods + adjustment period', permission: 'core.period.configure', body: z.object({ startYear: z.number().int().min(2020).max(2100) }),
  handler: ({ ctx, body }) => db.transaction((trx) => core.createFinancialYear(trx, ctx, body.startYear)),
});
c.get('/periods', { summary: 'Periods', permission: 'core.period.view', query: z.object({ financialYearId: z.string().uuid().optional() }), handler: ({ query }) => core.listPeriods(db, query.financialYearId) });
c.post('/periods/:id/status', {
  summary: 'Open, soft-close or close a period', permission: ['core.period.configure', 'core.period.close'], stepUp: true, params: idParam, status: 204,
  body: z.object({ status: z.enum(['open', 'soft_closed', 'closed']), reason: z.string().optional() }),
  handler: async ({ ctx, params, body }) => {
    await db.transaction((trx) => core.setPeriodStatus(trx, ctx, params.id, body.status, body.reason));
  },
});

// ── number series, holidays, rates ──
c.get('/number-series', { summary: 'Number series formats and usage', permission: 'core.series.view', handler: () => core.listNumberFormats(db) });
c.patch('/number-series/:key', {
  summary: 'Change a number format (only before first use)', permission: 'core.series.configure', params: z.object({ key: z.string() }), body: z.object({ template: z.string().min(5) }), status: 204,
  handler: async ({ ctx, params, body }) => { await db.transaction((trx) => core.updateNumberFormat(trx, ctx, params.key, body.template)); },
});
c.get('/holidays', { summary: 'Public holidays (excluded from SLA clocks)', permission: 'core.org.view', query: z.object({ year: z.coerce.number().optional() }), handler: ({ query }) => core.listHolidays(db, query.year) });
c.post('/holidays', {
  summary: 'Add or rename a public holiday', permission: 'core.code_table.configure', body: z.object({ date: dateStr, name: z.string().min(2) }), status: 204,
  handler: async ({ ctx, body }) => { await db.transaction((trx) => core.addHoliday(trx, ctx, body.date, body.name)); },
});
c.post('/exchange-rates', {
  summary: 'Record a daily exchange rate to KES', permission: 'core.code_table.configure', status: 204,
  body: z.object({ currency: z.string().length(3), date: dateStr, rate: z.string().regex(/^\d+(\.\d+)?$/) }),
  handler: async ({ ctx, body }) => { await db.transaction((trx) => core.setExchangeRate(trx, ctx, body.currency, body.date, body.rate)); },
});

// ── abbreviations ──
c.get('/abbreviations', {
  summary: 'List all abbreviations', permission: 'core.org.view',
  handler: () => db('core.abbreviation').select('code', 'meaning').orderBy('code'),
});
c.post('/abbreviations', {
  summary: 'Add an abbreviation', permission: 'core.code_table.configure',
  body: z.object({ code: z.string().trim().min(1).max(20).toUpperCase(), meaning: z.string().trim().min(2) }),
  handler: async ({ ctx, body }) => {
    await db('core.abbreviation').insert({ code: body.code, meaning: body.meaning, created_by: ctx.user.id });
    return { code: body.code, meaning: body.meaning };
  },
});
c.put('/abbreviations/:code', {
  summary: 'Update an abbreviation meaning', permission: 'core.code_table.configure', status: 204,
  params: z.object({ code: z.string() }),
  body: z.object({ meaning: z.string().trim().min(2) }),
  handler: async ({ ctx, params, body }) => {
    await db('core.abbreviation').where({ code: params.code }).update({ meaning: body.meaning, updated_by: ctx.user.id });
  },
});
c.delete('/abbreviations/:code', {
  summary: 'Delete an abbreviation', permission: 'core.code_table.configure', status: 204,
  params: z.object({ code: z.string() }),
  handler: async ({ params }) => {
    await db('core.abbreviation').where({ code: params.code }).delete();
  },
});
