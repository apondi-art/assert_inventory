import { z } from 'zod';
import { db } from '../../platform/db.js';
import { api } from '../../platform/http.js';
import { dateStr, idParam } from '../../platform/schemas.js';
import * as svc from './tagging.service.js';

const t = api('/tagging');
export const taggingRouter = t.router;

// ── tag requests ──────────────────────────────────────────────────────────────
t.get('/tag-requests', {
  summary: 'Tag requests', permission: 'assets.tag.create',
  query: z.object({ state: z.string().optional(), assetId: z.string().uuid().optional() }),
  handler: ({ query }) => svc.listTagRequests(db, query),
});

t.post('/tag-requests', {
  summary: 'Create a tag request (TAG)', permission: 'assets.tag.request_reprint',
  body: z.object({
    assetId: z.string().uuid(),
    isReplacement: z.boolean().default(false),
    replaceReason: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => db.transaction((trx) => svc.createTagRequest(trx, ctx, body)),
});

// ── active tags ───────────────────────────────────────────────────────────────
t.get('/tags', {
  summary: 'Active asset tags', permission: 'assets.tag.create',
  query: z.object({ assetId: z.string().uuid().optional(), q: z.string().optional() }),
  handler: async ({ query }) =>
    db('tagging.asset_tag as t')
      .join('assets.asset as a', 'a.id', 't.asset_id')
      .where('t.status', 'active')
      .modify((q) => {
        if (query.assetId) q.where('t.asset_id', query.assetId);
        if (query.q) q.whereILike('t.tag_code', `%${query.q}%`);
      })
      .select('t.*', 'a.asset_no', 'a.description', 'a.class_code', 'a.owner_unit_id')
      .orderBy('t.issued_at', 'desc'),
});

// Look up an asset by scanning a tag code (mobile PWA)
t.get('/tags/:id/qr.svg', {
  summary: 'QR code image for a tag', permission: 'assets.asset.view', params: idParam, status: 200,
  handler: async ({ params, res }) => {
    const t = await svc.getTag(db, params.id);
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.status(200).end(await svc.qrSvg(t.tag_code));
  },
});

t.get('/tags/:id', {
  summary: 'A tag with the details its label shows', permission: 'assets.asset.view', params: idParam,
  handler: ({ params }) => svc.getTag(db, params.id),
});

t.post('/tags/:id/printed', {
  summary: 'Record that a tag label was printed', permission: 'assets.tag.create', params: idParam, status: 204,
  handler: async ({ ctx, params }) => { await db.transaction((trx) => svc.recordLabelPrinted(trx, ctx, params.id)); },
});

t.get('/tags/scan/:tagCode', {
  summary: 'Resolve a scanned tag code to an asset', permission: 'assets.asset.view',
  params: z.object({ tagCode: z.string() }),
  handler: async ({ params }) => {
    const tag = await db('tagging.asset_tag').where({ tag_code: params.tagCode, status: 'active' }).first();
    if (!tag) return null;
    return db('assets.asset as a')
      .leftJoin('core.org_unit as ou', 'ou.id', 'a.owner_unit_id')
      .leftJoin('core.org_unit as lu', 'lu.id', 'a.location_unit_id')
      .where('a.id', tag.asset_id)
      .select('a.*', 'ou.name as owner_name', 'lu.name as location_name')
      .first();
  },
});

// ── physical verification ─────────────────────────────────────────────────────
t.get('/verifications', {
  summary: 'Verification events', permission: 'assets.verification.create',
  query: z.object({
    assetId: z.string().uuid().optional(), result: z.string().optional(),
    from: dateStr.optional(), to: dateStr.optional(),
  }),
  handler: ({ query }) => svc.listVerifications(db, query),
});

t.post('/verifications', {
  summary: 'Record a physical verification', permission: 'assets.verification.create',
  body: z.object({
    assetId: z.string().uuid(),
    locationFoundId: z.string().uuid().optional().nullable(),
    conditionId: z.string().uuid().optional().nullable(),
    result: z.enum(['found', 'not_found', 'fault_reported']),
    verificationCycle: z.enum(['annual', 'quarterly']).optional(),
    faultDescription: z.string().trim().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
    gpsLat: z.number().optional().nullable(),
    gpsLng: z.number().optional().nullable(),
    photoFileIds: z.array(z.string().uuid()).optional(),
  }),
  handler: ({ ctx, body }) => db.transaction((trx) => svc.recordVerification(trx, ctx, body)),
});

// ── reconciliation / overdue ──────────────────────────────────────────────────
t.get('/overdue-verification', {
  summary: 'Assets overdue for verification', permission: 'assets.verification.create',
  query: z.object({ classCode: z.string().optional(), ownerId: z.string().uuid().optional() }),
  handler: ({ query }) => svc.overdueVerification(db, query),
});
