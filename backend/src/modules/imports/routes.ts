import multer from 'multer';
import express from 'express';
import { z } from 'zod';
import { db } from '../../platform/db.js';
import { api, resolveCtx } from '../../platform/http.js';
import { idParam, pageQuery } from '../../platform/schemas.js';
import { badRequest, forbidden, unauthorized } from '../../platform/errors.js';
import { can } from '../iam/permissions.js';
import { enqueue } from '../../platform/jobs.js';
import * as svc from './service.js';

const i = api('/imports');
export const importsRouter = i.router;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024, files: 40 } });
const SYNC_BYTES = 5 * 1024 * 1024;

importsRouter.post('/', upload.array('files', 40), async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  try {
    const ctx = await resolveCtx(req);
    if (!ctx || ctx.pending) throw unauthorized();
    if (!can(ctx.user, 'imports.batch.create')) throw forbidden();
    const files = ((req.files as Express.Multer.File[]) ?? []).map((f) => ({ name: f.originalname, buffer: f.buffer }));
    const mode = req.body?.commitMode === 'per_sheet' ? 'per_sheet' : 'all_or_nothing';
    const b = await db.transaction((trx) => svc.createBatch(trx, ctx, files, { commitMode: mode }));
    if (b.totalBytes <= SYNC_BYTES) res.status(201).json(await svc.readBatch(db, b.id));
    else { await enqueue('imports.read', { batchId: b.id }); res.status(202).json(await svc.getBatchFor(db, ctx, b.id)); }
  } catch (e) { next(e); }
});

i.get('/', { summary: 'My import batches', permission: 'imports.batch.view', handler: ({ ctx }) => svc.listBatches(db, ctx) });
i.get('/registers', { summary: 'Registers that can be imported', permission: 'imports.batch.create', handler: ({ ctx }) => svc.importerList(ctx) });
i.get('/templates/:register', {
  summary: 'Download the import template for a register', permission: 'imports.batch.create', params: z.object({ register: z.string() }), status: 200,
  handler: async ({ params, res }) => {
    const t = await svc.buildTemplate(params.register);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${t.name}"`);
    res.status(200).end(t.data);
    return undefined;
  },
});
i.get('/saved-mappings', { summary: 'Saved column mappings for a register', permission: 'imports.batch.create', query: z.object({ register: z.string() }), handler: ({ ctx, query }) => svc.savedMappings(db, ctx, query.register) });
i.get('/:id', { summary: 'A batch with its sheets and counts', permission: 'imports.batch.view', params: idParam, handler: ({ ctx, params }) => svc.getBatchFor(db, ctx, params.id) });
i.patch('/:id/sheets/:sheetId', {
  summary: 'Confirm the register and column mapping of a sheet, or skip it', permission: 'imports.batch.create', params: z.object({ id: z.string().uuid(), sheetId: z.string().uuid() }), status: 204,
  body: z.object({ registerCode: z.string().nullable().optional(), mapping: z.record(z.string(), z.string().nullable()).optional(), skipped: z.boolean().optional(), saveAs: z.string().min(2).max(60).optional() }),
  handler: async ({ ctx, params, body }) => { await db.transaction((trx) => svc.mapSheet(trx, ctx, params.id, params.sheetId, body)); },
});
i.get('/:id/sheets/:sheetId/issues', {
  summary: 'Errors and warnings of a sheet by row, column and reason', permission: 'imports.batch.view', params: z.object({ id: z.string().uuid(), sheetId: z.string().uuid() }), query: pageQuery,
  handler: ({ ctx, params, query }) => svc.listIssues(db, ctx, params.id, params.sheetId, query.page, query.pageSize),
});
i.post('/:id/dry-run', { summary: 'Validate every row without saving', permission: 'imports.batch.create', params: idParam, status: 200, handler: ({ ctx, params }) => svc.dryRun(db, ctx, params.id) });
i.get('/:id/error-report', {
  summary: 'Excel error report in the original layout, errors highlighted', permission: 'imports.batch.view', params: idParam, status: 200,
  handler: async ({ ctx, params, res }) => {
    const buf = await svc.errorReport(db, ctx, params.id);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="import-errors.xlsx"');
    res.status(200).end(buf);
    return undefined;
  },
});
i.post('/:id/commit', {
  summary: 'Save the batch as drafts (all together or sheet by sheet). Records still follow their approval route.', permission: 'imports.batch.create', params: idParam, status: 200,
  body: z.object({ sheetIds: z.array(z.string().uuid()).optional() }).default({}), idempotent: true,
  handler: ({ ctx, params, body }) => svc.commitBatch(db, ctx, params.id, body),
});
i.post('/:id/cancel', { summary: 'Cancel the whole batch (before its records are approved)', permission: 'imports.batch.create', params: idParam, status: 204, handler: async ({ ctx, params }) => { await svc.rollbackBatch(db, ctx, params.id); } });

export const _badRequest = badRequest;
