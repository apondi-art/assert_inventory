import multer from 'multer';
import express from 'express';
import { z } from 'zod';
import { config } from '../../platform/config.js';
import { db } from '../../platform/db.js';
import { api, resolveCtx } from '../../platform/http.js';
import { dateStr, idParam } from '../../platform/schemas.js';
import { badRequest, unauthorized } from '../../platform/errors.js';
import * as files from './files.service.js';

const f = api('/files');
export const filesRouter = f.router;

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config().MAX_UPLOAD_MB * 1024 * 1024, files: 1 } });

// multipart upload (outside the JSON route helper, same auth rules)
filesRouter.post('/', upload.single('file'), async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  try {
    const ctx = await resolveCtx(req);
    if (!ctx) throw unauthorized();
    if (ctx.pending) throw unauthorized('Complete sign-in first');
    if (!req.file) throw badRequest('Attach a file in the "file" field');
    res.status(201).json(await db.transaction((trx) => files.uploadFile(trx, ctx, req.file!)));
  } catch (e) { next(e); }
});

f.get('/:id/download', {
  summary: 'Download a file (decrypted on the fly)', params: idParam, status: 200,
  handler: async ({ ctx, params, res }) => {
    const d = await db.transaction((trx) => files.downloadFile(trx, ctx, params.id));
    res.setHeader('Content-Type', d.mime);
    res.setHeader('Content-Disposition', `attachment; filename="${d.name.replace(/"/g, '')}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).end(d.data);
  },
});

const a = api('/attachments');
export const attachmentsRouter = a.router;
a.get('/', {
  summary: 'Attachments of a record', query: z.object({ ownerType: z.string(), ownerId: z.string().uuid() }),
  handler: ({ ctx, query }) => files.listAttachments(db, ctx, query.ownerType, query.ownerId),
});
a.post('/', {
  summary: 'Attach an uploaded file to a record (new version of the same type)', idempotent: true,
  body: z.object({ ownerType: z.string(), ownerId: z.string().uuid(), docType: z.string(), fileId: z.string().uuid(), docNumber: z.string().optional(), issuedOn: dateStr.optional(), expiresOn: dateStr.optional() }),
  handler: ({ ctx, body }) => db.transaction((trx) => files.attach(trx, ctx, body)),
});
a.post('/:id/void', {
  summary: 'Void an attachment (kept for audit)', params: idParam, status: 204, body: z.object({ reason: z.string().trim().min(3) }),
  handler: async ({ ctx, params, body }) => { await db.transaction((trx) => files.voidAttachment(trx, ctx, params.id, body.reason)); },
});
