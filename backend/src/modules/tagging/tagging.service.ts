import type { Db, Trx } from '../../platform/db.js';
import type { Ctx } from '../../platform/context.js';
import { conflict, invalidState, notFound } from '../../platform/errors.js';
import { audit } from '../audit/audit.service.js';
import { nextNumber } from '../core/core.service.js';
import { config } from '../../platform/config.js';
import QRCode from 'qrcode';
import { getAsset } from '../assets/assets.service.js';

// ── QR code ───────────────────────────────────────────────────────────────────
/**
 * What the QR code on a label says: a link to this tag on this system. A phone camera opens it, the person
 * signs in if they have not, and lands on the asset. (Set APP_URL to the address people actually reach.)
 */
export const scanUrl = (tagCode: string): string => `${config().APP_URL.replace(/\/$/, '')}/t/${encodeURIComponent(tagCode)}`;

export const qrSvg = (tagCode: string): Promise<string> =>
  QRCode.toString(scanUrl(tagCode), { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });

/** A tag with what the printed label shows. 404 when the tag's asset is outside the caller's departments, as for the asset itself. */
export async function getTag(db: Db, ctx: Ctx, id: string) {
  const t = await db('tagging.asset_tag as t').join('assets.asset as a', 'a.id', 't.asset_id').leftJoin('core.org_unit as ou', 'ou.id', 'a.owner_unit_id')
    .where('t.id', id).first('t.id', 't.tag_code', 't.status', 't.issued_at', 't.label_format', 'a.id as asset_id', 'a.asset_no', 'a.description', 'a.class_code', 'ou.name as owner_name');
  if (!t) throw notFound('Tag');
  await getAsset(db, ctx, t.asset_id);
  return { ...t, scan_url: scanUrl(t.tag_code) };
}

/** Record that a label was printed, so reprints are accountable. */
export async function recordLabelPrinted(db: Db, ctx: Ctx, id: string) {
  const t = await getTag(db, ctx, id);
  await audit(db, ctx, { action: 'print', objectType: 'asset_tag', objectId: id, after: { tagCode: t.tag_code, assetNo: t.asset_no } });
}

// ── tag generation ────────────────────────────────────────────────────────────
/** Generate a unique tag code from the asset number and issue a tag row. */
export async function issueTag(trx: Trx, assetId: string, tagRequestId: string | null, ctx: Ctx): Promise<{ id: string; tag_code: string; qr_data: string }> {
  const asset = await trx('assets.asset').where({ id: assetId }).forUpdate().first();
  if (!asset) throw notFound('Asset');

  // Void any existing active tag
  await trx('tagging.asset_tag').where({ asset_id: assetId, status: 'active' }).update({
    status: 'voided', voided_at: trx.raw('now()'), voided_by: ctx.user.id, void_reason: 'replaced by new tag',
  });

  const tagCode = await nextNumber(trx, 'TAG_CODE', { CLASS: asset.class_code });
  const qrData = scanUrl(tagCode);

  const [tag] = await trx('tagging.asset_tag').insert({
    asset_id: assetId, tag_code: tagCode, qr_data: qrData,
    tag_request_id: tagRequestId, issued_by: ctx.user.id,
  }).returning('*');

  await trx('assets.asset').where({ id: assetId }).update({
    tag_status: 'tagged', updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
  });

  return tag;
}

// ── tag request (TAG) ─────────────────────────────────────────────────────────
export async function createTagRequest(db: Db, ctx: Ctx, input: { assetId: string; isReplacement: boolean; replaceReason?: string | null }) {
  const asset = await db('assets.asset').where({ id: input.assetId }).first();
  if (!asset) throw notFound('Asset');
  if (asset.lifecycle_status === 'disposed') throw invalidState('Cannot tag a disposed asset');

  const existing = await db('tagging.tag_request').where({ asset_id: input.assetId })
    .whereIn('state', ['draft','submitted','in_approval','approved']).first();
  if (existing) throw conflict('A tag request is already pending for this asset');

  const [req] = await db('tagging.tag_request').insert({
    state: 'draft', asset_id: input.assetId,
    is_replacement: input.isReplacement, replace_reason: input.replaceReason ?? null,
    created_by: ctx.user.id,
  }).returning('*');

  await audit(db, ctx, { action: 'create', objectType: 'tag_request', objectId: req.id, after: req });
  return req;
}

export async function listTagRequests(db: Db, filter: { state?: string; assetId?: string } = {}) {
  return db('tagging.tag_request as t')
    .join('assets.asset as a', 'a.id', 't.asset_id')
    .modify((q) => {
      if (filter.state) q.where('t.state', filter.state);
      if (filter.assetId) q.where('t.asset_id', filter.assetId);
    })
    .select('t.*', 'a.asset_no', 'a.description', 'a.class_code', 'a.tag_status')
    .orderBy('t.created_at', 'desc');
}

export async function postTagRequest(trx: Trx, reqId: string, ctx: Ctx): Promise<void> {
  const req = await trx('tagging.tag_request').where({ id: reqId }).forUpdate().first();
  if (!req) throw notFound('Tag request');
  await issueTag(trx, req.asset_id, reqId, ctx);
  await trx('tagging.tag_request').where({ id: reqId }).update({
    state: 'posted', updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
  });
}

// ── physical verification ─────────────────────────────────────────────────────
export interface VerificationInput {
  assetId: string;
  locationFoundId?: string | null;
  conditionId?: string | null;
  result: 'found' | 'not_found' | 'fault_reported';
  verificationCycle?: 'annual' | 'quarterly';
  faultDescription?: string | null;
  notes?: string | null;
  gpsLat?: number | null;
  gpsLng?: number | null;
  photoFileIds?: string[];
}

export async function recordVerification(db: Db, ctx: Ctx, input: VerificationInput) {
  const asset = await db('assets.asset').where({ id: input.assetId }).first();
  if (!asset) throw notFound('Asset');

  const [v] = await db('tagging.verification').insert({
    asset_id: input.assetId,
    verified_by: ctx.user.id,
    location_found_id: input.locationFoundId ?? null,
    condition_id: input.conditionId ?? null,
    verification_cycle: input.verificationCycle ?? 'annual',
    result: input.result,
    fault_description: input.faultDescription ?? null,
    notes: input.notes ?? null,
    gps_lat: input.gpsLat ?? null,
    gps_lng: input.gpsLng ?? null,
    photo_file_ids: db.raw('?::uuid[]', [input.photoFileIds ?? []]),
  }).returning('*');

  // Update asset verification status
  const newVerStatus = input.result === 'found' ? 'verified' : input.result === 'not_found' ? 'not_found' : 'verified';
  await db('assets.asset').where({ id: input.assetId }).update({
    verification_status: newVerStatus,
    last_verified_at: db.raw('current_date'),
    condition_id: input.conditionId ?? asset.condition_id,
    updated_by: ctx.user.id,
    row_version: db.raw('row_version + 1'),
  });

  // If not found, escalate to 'missing' after the investigation period (handled by a job)
  if (input.result === 'not_found') {
    await db('assets.asset').where({ id: input.assetId }).update({ verification_status: 'not_found' });
  }

  await audit(db, ctx, { action: 'create', objectType: 'verification', objectId: v.id, after: v });
  return v;
}

export async function listVerifications(db: Db, filter: { assetId?: string; result?: string; from?: string; to?: string } = {}) {
  return db('tagging.verification as v')
    .join('assets.asset as a', 'a.id', 'v.asset_id')
    .modify((q) => {
      if (filter.assetId) q.where('v.asset_id', filter.assetId);
      if (filter.result) q.where('v.result', filter.result);
      if (filter.from) q.where('v.verified_at', '>=', filter.from);
      if (filter.to) q.where('v.verified_at', '<=', filter.to);
    })
    .select('v.*', 'a.asset_no', 'a.description', 'a.class_code', 'a.owner_unit_id')
    .orderBy('v.verified_at', 'desc');
}

// ── asset reconciliation ──────────────────────────────────────────────────────
/** Returns assets that have not been verified within their expected cycle. */
export async function overdueVerification(db: Db, filter: { classCode?: string; ownerId?: string } = {}) {
  return db.raw(`
    SELECT a.id, a.asset_no, a.description, a.class_code, a.owner_unit_id,
           a.verification_status, a.last_verified_at,
           CASE a.class_code WHEN 'PTA' THEN 90 WHEN 'MV' THEN 90 ELSE 365 END AS cycle_days,
           now()::date - a.last_verified_at AS days_since_verified
      FROM assets.asset a
     WHERE a.lifecycle_status = 'active'
       AND (
         a.last_verified_at IS NULL
         OR now()::date - a.last_verified_at >
            CASE a.class_code WHEN 'PTA' THEN 90 WHEN 'MV' THEN 90 ELSE 365 END
       )
       ${filter.classCode ? db.raw('AND a.class_code = ?', [filter.classCode]).toString() : ''}
       ${filter.ownerId ? db.raw('AND a.owner_unit_id = ?', [filter.ownerId]).toString() : ''}
     ORDER BY a.owner_unit_id, a.class_code, a.asset_no
  `).then((r) => r.rows);
}
