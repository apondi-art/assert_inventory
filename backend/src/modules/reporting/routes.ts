import multer from 'multer';
import express from 'express';
import { z } from 'zod';
import { db } from '../../platform/db.js';
import { api, resolveCtx } from '../../platform/http.js';
import { idParam } from '../../platform/schemas.js';
import { notFound, badRequest, unauthorized, forbidden } from '../../platform/errors.js';
import { loadAuthUser } from '../iam/user-loader.js';
import { can } from '../iam/permissions.js';
import { canView, getDataset, listDatasets } from './datasets.js';
import { describeDataset, filterOptions, optionsSchema, querySchema, runQuery } from './query.js';
import { globalSearch } from './search.js';
import * as svc from './reporting.service.js';
import * as treasury from './treasury.service.js';
import * as requests from './export-requests.js';
import * as rules from './download-rules.js';

const r = api('/reporting');
export const reportingRouter = r.router;

const templateUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 1 } });

r.get('/datasets', {
  summary: 'Datasets you can query, with their columns and filter operators', permission: 'reporting.report.view',
  handler: ({ ctx }) => listDatasets().filter((d) => canView(d, ctx.user)).map((d) => describeDataset(d, ctx)),
});
r.get('/datasets/:key', {
  summary: 'One dataset definition', permission: 'reporting.report.view', params: z.object({ key: z.string() }),
  handler: ({ ctx, params }) => {
    const d = getDataset(params.key);
    if (!d || !canView(d, ctx.user)) throw notFound('Dataset');
    return describeDataset(d, ctx);
  },
});

r.post('/datasets/:key/options', {
  summary: 'The values a column can be filtered by, with counts', permission: 'reporting.report.view', status: 200, params: z.object({ key: z.string() }), body: optionsSchema,
  handler: ({ ctx, params, body }) => filterOptions(db, ctx, params.key, body),
});

// The one query endpoint every list screen uses (guide §12.1).
r.post('/query', {
  summary: 'Run a dataset query: columns, filters, search, as-at, grouping, aggregates, sort, paging', status: 200, body: querySchema,
  handler: ({ ctx, body }) => runQuery(db, ctx, body),
});

r.get('/search', {
  summary: 'Global search across everything you may see', permission: 'reporting.report.view', query: z.object({ q: z.string().trim().min(1).max(200) }),
  handler: ({ ctx, query }) => globalSearch(db, ctx, query.q),
});

r.get('/views', { summary: 'Saved views of a dataset', permission: 'reporting.view.create', query: z.object({ dataset: z.string() }), handler: ({ ctx, query }) => svc.listViews(db, ctx, query.dataset) });
r.get('/views/share-scope', { summary: 'The departments you may share a view with', permission: 'reporting.view.create', handler: ({ ctx }) => svc.shareScope(ctx) });
r.post('/views', {
  summary: 'Save the current columns, filters, sort and grouping as a view', permission: 'reporting.view.create',
  body: z.object({ dataset: z.string(), name: z.string().trim().min(2).max(80), visibility: z.enum(['personal', 'department', 'county']).default('personal'), departmentId: z.string().uuid().nullable().optional(), definition: querySchema.partial({ dataset: true }) }),
  handler: async ({ ctx, body }) => ({ id: await svc.saveView(db, ctx, { ...body, definition: { ...body.definition, dataset: body.dataset } as never }) }),
});
r.delete('/views/:id', { summary: 'Delete a view', permission: 'reporting.view.create', params: idParam, status: 204, handler: async ({ ctx, params }) => { await svc.deleteView(db, ctx, params.id); } });

// ── downloads: preview, request, collect once released ──
const exportBody = z.object({ departmentId: z.string().uuid().nullable().optional(), query: querySchema, format: z.enum(['csv', 'xlsx', 'pdf']), orientation: z.enum(['portrait', 'landscape']).optional() });
r.post('/export-requests/preview', {
  summary: 'The start of the file in the chosen format, and who must approve it. Creates nothing.', permission: 'reporting.dataset.export', status: 200, body: exportBody,
  handler: ({ ctx, body }) => requests.previewExport(db, ctx, body.query, body.format, body.orientation, body.departmentId),
});
r.post('/export-requests', {
  summary: 'Request a download. It is released by a download rule or by approval.', permission: 'reporting.dataset.export', idempotent: true,
  body: exportBody.extend({ purpose: z.string().trim().min(3).max(500) }),
  handler: async ({ ctx, body }) => {
    const made = await db.transaction((trx) => requests.createExportRequest(trx, ctx, body));
    if (made.large) await requests.enqueuePreparation(made.id); // after the request is committed
    return requests.getExportRequest(db, ctx, made.id);
  },
});
r.get('/export-requests', { summary: 'My download requests', permission: 'reporting.dataset.export', handler: ({ ctx }) => requests.listExportRequests(db, ctx) });
r.get('/export-requests/:id', { summary: 'One of my download requests', permission: 'reporting.dataset.export', params: idParam, handler: ({ ctx, params }) => requests.getExportRequest(db, ctx, params.id) });
r.get('/export-requests/:id/download', {
  summary: 'Download a released file', permission: 'reporting.dataset.export', params: idParam, status: 200,
  handler: async ({ ctx, params, res }) => {
    const d = await db.transaction((trx) => requests.downloadExport(trx, ctx, params.id));
    res.setHeader('Content-Type', d.mime);
    res.setHeader('Content-Disposition', `attachment; filename="${d.name}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).end(d.data);
    return undefined;
  },
});

// ── download rules: the exceptions to approval ──
const list = z.array(z.string().trim().min(1)).max(100);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();
const ruleBody = z.object({
  name: z.string().trim().min(3).max(100), reason: z.string().trim().min(3).max(500),
  roles: list.optional(), users: z.array(z.string().uuid()).max(100).optional(), departments: z.array(z.string().uuid()).max(100).optional(),
  datasets: list.optional(), modules: list.optional(), formats: z.array(z.enum(['csv', 'xlsx', 'pdf'])).optional(),
  maxRows: z.number().int().min(1).nullable().optional(), includePersonalData: z.boolean().optional(), startsOn: day.optional(), endsOn: day.optional(), active: z.boolean().optional(),
});
r.get('/download-rules', { summary: 'Exceptions that release downloads without approval', permission: 'reporting.download_rule.configure', handler: () => rules.listRules(db) });
r.post('/download-rules', {
  summary: 'Add a download rule', permission: 'reporting.download_rule.configure', stepUp: true, body: ruleBody,
  handler: ({ ctx, body }) => db.transaction((trx) => rules.createRule(trx, ctx, body)),
});
r.patch('/download-rules/:id', {
  summary: 'Change or switch off a download rule', permission: 'reporting.download_rule.configure', stepUp: true, params: idParam, status: 200, body: ruleBody.partial(),
  handler: ({ ctx, params, body }) => db.transaction((trx) => rules.updateRule(trx, ctx, params.id, body)),
});

r.get('/dashboard', { summary: 'Dashboard tiles for my role', permission: 'reporting.dashboard.view', handler: ({ ctx }) => svc.loadDashboard(db, ctx) });

// ── Treasury templates ───────────────────────────────────────────────────────

r.get('/treasury/templates', {
  summary: 'List treasury template configurations',
  permission: 'reporting.treasury.create',
  handler: () => treasury.listTemplates(db),
});

r.put('/treasury/templates/:code', {
  summary: 'Save template layout config',
  permission: 'reporting.treasury.create',
  params: z.object({ code: z.string().min(1) }),
  body: z.object({
    firstDataRow: z.number().int().min(1),
    columns: z.array(z.string()).min(1),
    sheetName: z.string().optional(),
  }),
  handler: ({ ctx, params, body }) => treasury.saveTemplateLayout(db, ctx, params.code, body),
});

// multipart upload — outside JSON route helper so we can read the raw buffer
reportingRouter.post('/treasury/templates/:code/upload', templateUpload.single('file'), async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  try {
    const ctx = await resolveCtx(req);
    if (!ctx || ctx.pending) throw unauthorized();
    if (!can(ctx.user, 'reporting.treasury.create')) throw forbidden('You do not have permission to manage treasury templates');
    if (!req.file) throw badRequest('Attach an Excel file in the "file" field');
    const code = (req.params as Record<string, string>).code;
    if (!code) throw badRequest('Template code is required');
    await treasury.uploadTemplateFile(db, ctx, code, req.file.originalname, req.file.buffer);
    res.status(204).end();
  } catch (e) { next(e); }
});

r.post('/treasury/templates/:code/export', {
  summary: 'Generate a treasury-format export for one register',
  permission: 'reporting.treasury.export',
  params: z.object({ code: z.string().min(1) }),
  body: z.object({ departmentId: z.string().uuid().optional() }).optional(),
  handler: async ({ ctx, params, body, res }) => {
    const out = await treasury.generateTreasuryExport(db, ctx, params.code, body ?? {});
    res.setHeader('Content-Type', out.mime);
    res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
    res.status(200).end(out.data);
    return undefined;
  },
});

// ── Quarterly Treasury Pack ──────────────────────────────────────────────────

r.get('/treasury/packs', {
  summary: 'List quarterly treasury packs',
  permission: ['reporting.treasury.create', 'reporting.treasury.export'],
  handler: ({ ctx }) => treasury.listPacks(db, ctx),
});

r.post('/treasury/packs', {
  summary: 'Start generating a quarterly treasury pack',
  permission: 'reporting.treasury.create',
  body: z.object({
    periodLabel: z.string().trim().min(2),
    financialYear: z.string().trim().min(4),
    scope: z.enum(['county', 'department']).optional(),
    departmentId: z.string().uuid().optional().nullable(),
  }),
  handler: ({ ctx, body }) => treasury.createPack(db, ctx, body),
});

r.get('/treasury/packs/:id/download', {
  summary: 'Download a completed treasury pack ZIP',
  permission: 'reporting.treasury.export',
  params: idParam,
  handler: async ({ ctx, params, res }) => {
    const out = await treasury.downloadPack(db, ctx, params.id);
    res.setHeader('Content-Type', out.mime);
    res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
    res.status(200).end(out.data);
    return undefined;
  },
});

export const _unused = loadAuthUser;
