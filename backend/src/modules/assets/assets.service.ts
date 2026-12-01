import type { Knex } from 'knex';
import type { Db, Trx } from '../../platform/db.js';
import type { Ctx } from '../../platform/context.js';
import { AppError, ErrorCode, badRequest, conflict, forbidden, invalidState, notFound } from '../../platform/errors.js';
import { audit } from '../audit/audit.service.js';
import { assertCodeValue, currentOpenPeriod, nextNumber, descendantIds, owningDepartment } from '../core/core.service.js';
import { scopeFor } from '../iam/permissions.js';
import { parseClassAttrs } from './class-fields.js';

/** The latest approval request for a document, so lists can link to it. */
export const workflowInstanceOf = (db: Db, type: string, alias: string) =>
  db.raw(`(SELECT i.id FROM workflow.instance i WHERE i.document_type = ? AND i.document_id = ${alias}.id ORDER BY i.created_at DESC LIMIT 1) AS workflow_instance_id`, [type]);

// ── constants ────────────────────────────────────────────────────────────────
export const ASSET_CLASSES = ['LAND','BLDG','MV','OFF','ICT','FURN','PM','PTA','INTG','RAIL','ROAD','INFRA','BIO','SUBS','WIP'] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

/** Classes that do not depreciate. */
export const NON_DEPRECIABLE = new Set<AssetClass>(['LAND', 'WIP']);

// ── helpers ──────────────────────────────────────────────────────────────────
async function requireOpenPeriod(db: Db): Promise<{ id: string }> {
  const p = await currentOpenPeriod(db);
  if (!p) throw new AppError(409, 'No open accounting period. Ask Finance to open a period.', ErrorCode.PERIOD_CLOSED);
  return p;
}

/** Org unit ids a user holds a permission for (expanded to all descendant units). */
export async function unitScope(db: Db, ctx: Ctx, permission: string): Promise<{ countyWide: boolean; unitIds: string[] }> {
  const s = scopeFor(ctx.user, permission);
  if (s.countyWide) return { countyWide: true, unitIds: [] };
  const expanded = new Set<string>();
  for (const id of s.departmentIds) {
    for (const did of await descendantIds(db, id)) expanded.add(did);
  }
  return { countyWide: false, unitIds: [...expanded] };
}

const assetScope = (db: Db, ctx: Ctx) => unitScope(db, ctx, 'assets.asset.view');

/**
 * Leases belong to the department in owner_unit_id. County-wide roles see all
 * of them, including old leases with no department; everyone else sees only
 * leases owned by a unit in their scope.
 */
export async function scopeLeases(db: Db, ctx: Ctx, permission: string, q: Knex.QueryBuilder, col: string): Promise<void> {
  const s = await unitScope(db, ctx, permission);
  if (!s.countyWide) q.whereIn(col, s.unitIds);
}

/** A lease belongs to the department that owns its asset; keep it in step when the asset changes hands. */
async function moveAssetLeases(trx: Trx, assetId: string, ownerUnitId: string): Promise<void> {
  await trx('assets.lease').where({ asset_id: assetId }).update({ owner_unit_id: ownerUnitId });
}

export async function checkLeaseAccess(db: Db, ctx: Ctx, permission: string, ownerUnitId: string | null | undefined): Promise<void> {
  const s = await unitScope(db, ctx, permission);
  if (s.countyWide) return;
  if (!ownerUnitId || !s.unitIds.includes(ownerUnitId)) throw forbidden();
}

// ── who may see or add documents ─────────────────────────────────────────────
/** Everything the person's grants for these permissions reach: county-wide, or these departments and what sits under them. */
async function reach(db: Db, ctx: Ctx, perms: string[]): Promise<{ countyWide: boolean; unitIds: Set<string> }> {
  const unitIds = new Set<string>();
  for (const perm of perms) {
    const s = scopeFor(ctx.user, perm);
    if (s.countyWide) return { countyWide: true, unitIds };
    for (const id of s.departmentIds) for (const d of await descendantIds(db, id)) unitIds.add(d);
  }
  return { countyWide: false, unitIds };
}

const REG_VIEW_PERMS = ['assets.registration.create', 'assets.registration.approve', 'assets.registration.validate_post', 'assets.asset.view'];

/** May this person list or download a registration's documents? Same department reach as the registration itself. */
export async function mayViewRegistrationDocs(db: Db, ctx: Ctx, id: string): Promise<boolean> {
  const r = await db('assets.registration').where({ id }).first('owner_unit_id');
  if (!r) return false;
  const { countyWide, unitIds } = await reach(db, ctx, REG_VIEW_PERMS);
  return countyWide || unitIds.has(r.owner_unit_id);
}

/** Documents can be added to a registration only by someone who may create it in that department, and only while it is a draft or returned. */
export async function mayAttachToRegistration(db: Db, ctx: Ctx, id: string): Promise<boolean> {
  const r = await db('assets.registration').where({ id }).first('owner_unit_id', 'state');
  if (!r || !['draft', 'returned'].includes(r.state)) return false;
  const { countyWide, unitIds } = await reach(db, ctx, ['assets.registration.create']);
  return countyWide || unitIds.has(r.owner_unit_id);
}

/** May this person see the asset (and so its documents)? Same test as opening the asset. */
export async function mayViewAssetDocs(db: Db, ctx: Ctx, id: string): Promise<boolean> {
  try { await getAsset(db, ctx, id); return true; } catch { return false; }
}

/**
 * Documents on a posted asset (title deed, log book) change only through county-wide roles, since replacing
 * one is a change to the asset record and a department officer's change would skip approval.
 */
export async function mayAttachToAsset(db: Db, ctx: Ctx, id: string): Promise<boolean> {
  if (!scopeFor(ctx.user, 'assets.registration.create').countyWide) return false;
  return mayViewAssetDocs(db, ctx, id);
}

// ── asset list / get ─────────────────────────────────────────────────────────
export interface AssetFilter {
  classCode?: string;
  ownerId?: string;
  custodianId?: string;
  lifecycleStatus?: string;
  tagStatus?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}

export async function listAssets(db: Db, ctx: Ctx, filter: AssetFilter = {}) {
  const { countyWide, unitIds } = await assetScope(db, ctx);
  const page = filter.page ?? 1;
  const pageSize = Math.min(filter.pageSize ?? 50, 200);

  const base = db('assets.asset as a')
    .leftJoin('core.org_unit as ou', 'ou.id', 'a.owner_unit_id')
    .leftJoin('core.org_unit as lu', 'lu.id', 'a.location_unit_id')
    .modify((q) => {
      if (!countyWide && unitIds.length) q.whereIn('a.owner_unit_id', unitIds);
      if (filter.classCode) q.where('a.class_code', filter.classCode);
      if (filter.ownerId) q.where('a.owner_unit_id', filter.ownerId);
      if (filter.custodianId) q.where('a.custodian_id', filter.custodianId);
      if (filter.lifecycleStatus) q.where('a.lifecycle_status', filter.lifecycleStatus);
      if (filter.tagStatus) q.where('a.tag_status', filter.tagStatus);
      if (filter.q) q.where((inner) => inner
        .whereILike('a.asset_no', `%${filter.q}%`)
        .orWhereILike('a.description', `%${filter.q}%`)
        .orWhereILike('a.serial_no', `%${filter.q}%`),
      );
    });

  const [{ count }] = await base.clone().count('a.id as count');
  const rows = await base
    .select('a.*', 'ou.name as owner_name', 'lu.name as location_name')
    .orderBy([{ column: 'a.class_code' }, { column: 'a.asset_no', order: 'asc' }])
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return { data: rows, total: Number(count), page, pageSize, pages: Math.max(1, Math.ceil(Number(count) / pageSize)) };
}

export async function getAsset(db: Db, ctx: Ctx, id: string) {
  const { countyWide, unitIds } = await assetScope(db, ctx);
  const a = await db('assets.asset as a')
    .leftJoin('core.org_unit as ou', 'ou.id', 'a.owner_unit_id')
    .leftJoin('core.org_unit as lu', 'lu.id', 'a.location_unit_id')
    .leftJoin('core.code_value as sf', 'sf.id', 'a.source_of_funds_id')
    .leftJoin('core.code_value as ma', 'ma.id', 'a.mode_of_acquisition_id')
    .leftJoin('core.code_value as cn', 'cn.id', 'a.condition_id')
    .where('a.id', id)
    .modify((q) => { if (!countyWide && unitIds.length) q.whereIn('a.owner_unit_id', unitIds); })
    .select('a.*', 'ou.name as owner_name', 'lu.name as location_name',
      'sf.name as source_of_funds_name', 'ma.name as mode_of_acquisition_name', 'cn.name as condition_name')
    .first();
  if (!a) throw notFound('Asset');

  const ledger = await db('assets.asset_ledger').where({ asset_id: id }).orderBy('posted_at', 'asc');
  const tag = await db('tagging.asset_tag').where({ asset_id: id, status: 'active' }).first() ?? null;
  const latestVerification = await db('tagging.verification').where({ asset_id: id }).orderBy('verified_at', 'desc').first() ?? null;

  return { ...a, ledger, tag, latestVerification };
}

// ── registration (REG / OPN / TIN) ───────────────────────────────────────────
export interface RegistrationInput {
  docType: 'REG' | 'OPN' | 'TIN';
  ownerUnitId: string;
  classCode: string;
  subCategoryId?: string | null;
  description: string;
  serialNo?: string | null;
  make?: string | null;
  model?: string | null;
  yearOfPurchase?: number | null;
  acquisitionDate?: string | null;
  commissionedDate?: string | null;
  sourceOfFundsId?: string | null;
  modeOfAcquisitionId?: string | null;
  acquisitionCost: string;
  conditionId?: string | null;
  attrs?: Record<string, unknown>;
  remarks?: string | null;
  notes?: string | null;
}

export async function createRegistration(db: Db, ctx: Ctx, input: RegistrationInput, opts: { requireClassFields?: boolean } = {}) {
  if (!ASSET_CLASSES.includes(input.classCode as AssetClass)) throw badRequest(`Unknown asset class: ${input.classCode}`);
  const attrs = parseClassAttrs(input.classCode, input.attrs, opts.requireClassFields ?? false);
  await assertCodeValue(db, 'source_of_funds', input.sourceOfFundsId, 'source of funds');
  await assertCodeValue(db, 'acquisition_mode', input.modeOfAcquisitionId, 'mode of acquisition');
  await assertCodeValue(db, 'condition', input.conditionId, 'condition');
  const [reg] = await db('assets.registration').insert({
    doc_type: input.docType, state: 'draft',
    owner_unit_id: input.ownerUnitId, class_code: input.classCode,
    sub_category_id: input.subCategoryId ?? null, description: input.description.trim(),
    serial_no: input.serialNo ?? null, make: input.make ?? null, model: input.model ?? null,
    year_of_purchase: input.yearOfPurchase ?? null, acquisition_date: input.acquisitionDate ?? null,
    commissioned_date: input.commissionedDate ?? null, source_of_funds_id: input.sourceOfFundsId ?? null,
    mode_of_acquisition_id: input.modeOfAcquisitionId ?? null, acquisition_cost: input.acquisitionCost,
    condition_id: input.conditionId ?? null, attrs: JSON.stringify(attrs),
    remarks: input.remarks ?? null, notes: input.notes ?? null, created_by: ctx.user.id,
  }).returning('*');
  await audit(db, ctx, { action: 'create', objectType: 'registration', objectId: reg.id, after: reg });
  return reg;
}

/**
 * Draft registration created by another module (e.g. inventory capitalising a
 * GRN line). The assets module owns validation here; the asset number is
 * assigned by postRegistration when the REG document is approved and posted.
 */
export interface DraftRegistrationInput {
  classCode: string;
  description: string;
  /**
   * Decimal string, e.g. "95000.00". Up to 4 decimals are accepted (GRN unit
   * costs are numeric(18,4)); Postgres rounds to the column's 2 decimals.
   * Never converted to a JS number, so there is no float rounding.
   */
  cost: string;
  ownerUnitId: string;
  acquisitionDate?: string | Date | null;
  /** The unit's serial number, when the stock item is tracked by serial (from a GRN). */
  serialNo?: string | null;
  /** Where the draft came from, stored in attrs.source for traceability. */
  source: { module: string; [key: string]: unknown };
}

export async function createDraftRegistration(db: Db, ctx: Ctx, input: DraftRegistrationInput): Promise<{ id: string }> {
  if (!ASSET_CLASSES.includes(input.classCode as AssetClass)) throw badRequest(`Unknown asset class: ${input.classCode}`);
  const description = input.description?.trim();
  if (!description) throw badRequest('Description is required');
  const cost = typeof input.cost === 'string' ? input.cost.trim() : '';
  // must be > 0 after rounding to 2 decimals, so a non-zero digit must appear before the 3rd decimal
  if (!/^\d{1,14}(\.\d{1,4})?$/.test(cost) || !/[1-9]/.test(cost.replace(/(\.\d{2})\d*$/, '$1'))) {
    throw badRequest('Acquisition cost must be a positive decimal, e.g. 95000.00');
  }
  const owner = await db('core.org_unit').where({ id: input.ownerUnitId }).first('id');
  if (!owner) throw badRequest('Owner unit not found');
  if (!input.source?.module) throw badRequest('Draft registration source is required');

  const acquisitionDate = input.acquisitionDate instanceof Date
    ? input.acquisitionDate.toISOString().slice(0, 10)
    : input.acquisitionDate ?? null;

  const reg = await createRegistration(db, ctx, {
    docType: 'REG',
    ownerUnitId: input.ownerUnitId,
    classCode: input.classCode,
    description,
    acquisitionCost: cost,
    acquisitionDate,
    serialNo: input.serialNo ?? null,
    attrs: { source: input.source },
  });
  return { id: reg.id };
}

export async function updateRegistration(db: Db, ctx: Ctx, id: string, patch: Partial<RegistrationInput> & { rowVersion: number }) {
  const before = await db('assets.registration').where({ id }).first();
  if (!before) throw notFound('Registration');
  if (!['draft', 'returned'].includes(before.state)) throw invalidState('Only draft or returned registrations can be edited');
  // Keep what other modules wrote (attrs.source) when the form sends only class fields.
  const attrs = patch.attrs !== undefined
    ? { ...(before.attrs?.source ? { source: before.attrs.source } : {}), ...parseClassAttrs(before.class_code, patch.attrs, true) }
    : undefined;
  const n = await db('assets.registration').where({ id, row_version: patch.rowVersion }).update({
    description: patch.description?.trim() ?? before.description,
    serial_no: patch.serialNo !== undefined ? patch.serialNo : before.serial_no,
    make: patch.make !== undefined ? patch.make : before.make,
    model: patch.model !== undefined ? patch.model : before.model,
    year_of_purchase: patch.yearOfPurchase !== undefined ? patch.yearOfPurchase : before.year_of_purchase,
    acquisition_date: patch.acquisitionDate !== undefined ? patch.acquisitionDate : before.acquisition_date,
    commissioned_date: patch.commissionedDate !== undefined ? patch.commissionedDate : before.commissioned_date,
    source_of_funds_id: patch.sourceOfFundsId !== undefined ? patch.sourceOfFundsId : before.source_of_funds_id,
    mode_of_acquisition_id: patch.modeOfAcquisitionId !== undefined ? patch.modeOfAcquisitionId : before.mode_of_acquisition_id,
    acquisition_cost: patch.acquisitionCost ?? before.acquisition_cost,
    condition_id: patch.conditionId !== undefined ? patch.conditionId : before.condition_id,
    attrs: attrs !== undefined ? JSON.stringify(attrs) : before.attrs,
    remarks: patch.remarks !== undefined ? patch.remarks : before.remarks,
    notes: patch.notes !== undefined ? patch.notes : before.notes,
    updated_by: ctx.user.id, row_version: db.raw('row_version + 1'),
  });
  if (n === 0) throw new AppError(409, 'This registration was changed by someone else. Refresh and try again.', ErrorCode.VERSION_CONFLICT);
  await audit(db, ctx, { action: 'update', objectType: 'registration', objectId: id, before, after: patch });
}

export async function getRegistration(db: Db, id: string) {
  const r = await db('assets.registration as r')
    .leftJoin('core.org_unit as u', 'u.id', 'r.owner_unit_id')
    .where({ 'r.id': id })
    .first('r.*', 'u.name as owner_unit_name');
  if (!r) throw notFound('Registration');
  return r;
}

export async function listRegistrations(db: Db, ctx: Ctx, filter: { state?: string; docType?: string; page?: number; pageSize?: number } = {}) {
  const { countyWide, unitIds } = await assetScope(db, ctx);
  const page = filter.page ?? 1;
  const pageSize = Math.min(filter.pageSize ?? 50, 200);
  const base = db('assets.registration').modify((q) => {
    if (!countyWide && unitIds.length) q.whereIn('owner_unit_id', unitIds);
    if (filter.state) q.where('state', filter.state);
    if (filter.docType) q.where('doc_type', filter.docType);
  });
  const [{ count }] = await base.clone().count('id as count');
  const rows = await base.orderBy('created_at', 'desc').limit(pageSize).offset((page - 1) * pageSize);
  return { data: rows, total: Number(count), page, pageSize, pages: Math.max(1, Math.ceil(Number(count) / pageSize)) };
}

// ── posting handler (workflow engine calls this after final step) ─────────────
export async function postRegistration(trx: Trx, reg: {
  id: string; doc_type: string; owner_unit_id: string; class_code: string; description: string;
  acquisition_cost: string | number; acquisition_date?: string | null; commissioned_date?: string | null;
  sub_category_id?: string | null; serial_no?: string | null; make?: string | null; model?: string | null;
  year_of_purchase?: number | null; source_of_funds_id?: string | null; mode_of_acquisition_id?: string | null;
  condition_id?: string | null; attrs?: unknown; remarks?: string | null;
  asset_id?: string | null; maintenance_cost?: string | number | null; capitalise_amount?: string | number | null;
}, ctx: Ctx): Promise<string> {
  const period = await requireOpenPeriod(trx);
  const cost = Number(reg.acquisition_cost);

  if (reg.doc_type === 'AMD' || reg.doc_type === 'RCL') {
    if (!reg.asset_id) throw invalidState('AMD/RCL must reference an existing asset');
    const existing = await trx('assets.asset').where({ id: reg.asset_id }).forUpdate().first();
    if (!existing) throw notFound('Asset to amend');
    await trx('assets.asset').where({ id: reg.asset_id }).update({
      description: reg.description || existing.description,
      serial_no: reg.serial_no ?? existing.serial_no, make: reg.make ?? existing.make, model: reg.model ?? existing.model,
      year_of_purchase: reg.year_of_purchase ?? existing.year_of_purchase,
      acquisition_date: reg.acquisition_date ?? existing.acquisition_date,
      source_of_funds_id: reg.source_of_funds_id ?? existing.source_of_funds_id,
      mode_of_acquisition_id: reg.mode_of_acquisition_id ?? existing.mode_of_acquisition_id,
      condition_id: reg.condition_id ?? existing.condition_id,
      class_code: reg.doc_type === 'RCL' ? (reg.class_code || existing.class_code) : existing.class_code,
      sub_category_id: reg.sub_category_id ?? existing.sub_category_id,
      attrs: reg.attrs !== undefined ? JSON.stringify(reg.attrs) : existing.attrs,
      remarks: reg.remarks ?? existing.remarks,
      updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
    });
    await trx('assets.asset_ledger').insert({
      asset_id: reg.asset_id, event: reg.doc_type === 'RCL' ? 'reclassification' : 'amendment',
      tx_type: reg.doc_type, tx_id: reg.id, period_id: period.id,
      field_name: 'amendment', old_value_json: JSON.stringify(existing), new_value_json: JSON.stringify(reg),
      posted_at: trx.raw('now()'), posted_by: ctx.user.id,
    });
    return reg.asset_id;
  }

  if (reg.doc_type === 'MNT') {
    if (!reg.asset_id) throw invalidState('MNT must reference an existing asset');
    const capitalise = Number(reg.capitalise_amount ?? 0);
    if (capitalise <= 0) return reg.asset_id;
    const existing = await trx('assets.asset').where({ id: reg.asset_id }).forUpdate().first();
    if (!existing) throw notFound('Asset');
    const newCost = Number(existing.acquisition_cost) + capitalise;
    const newNbv = Number(existing.nbv) + capitalise;
    await trx('assets.asset').where({ id: reg.asset_id }).update({
      acquisition_cost: newCost, nbv: newNbv, updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
    });
    await trx('assets.asset_ledger').insert({
      asset_id: reg.asset_id, event: 'cost_set', tx_type: 'MNT', tx_id: reg.id,
      period_id: period.id, debit: capitalise, opening_nbv: existing.nbv, closing_nbv: newNbv,
      posted_at: trx.raw('now()'), posted_by: ctx.user.id,
    });
    return reg.asset_id;
  }

  if (reg.doc_type === 'FND') {
    if (!reg.asset_id) throw invalidState('FND must reference an existing asset');
    await trx('assets.asset').where({ id: reg.asset_id }).update({
      lifecycle_status: 'active', verification_status: 'found', updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
    });
    await trx('assets.asset_ledger').insert({
      asset_id: reg.asset_id, event: 'found', tx_type: 'FND', tx_id: reg.id,
      period_id: period.id, posted_at: trx.raw('now()'), posted_by: ctx.user.id,
    });
    return reg.asset_id;
  }

  // REG / OPN / TIN — create a new asset
  const deptRow = await trx('core.org_unit').where({ id: reg.owner_unit_id }).first('code');
  const deptCode = deptRow?.code ?? 'UNKNOWN';
  const year = new Date().getFullYear();
  const assetNo = await nextNumber(trx, 'ASSET', { CLASS: reg.class_code, DEPT: deptCode, YEAR: year });
  const [asset] = await trx('assets.asset').insert({
    asset_no: assetNo, class_code: reg.class_code, sub_category_id: reg.sub_category_id ?? null,
    description: reg.description, serial_no: reg.serial_no ?? null, make: reg.make ?? null,
    model: reg.model ?? null, year_of_purchase: reg.year_of_purchase ?? null,
    acquisition_date: reg.acquisition_date ?? null, commissioned_date: reg.commissioned_date ?? null,
    source_of_funds_id: reg.source_of_funds_id ?? null, mode_of_acquisition_id: reg.mode_of_acquisition_id ?? null,
    acquisition_cost: cost, accumulated_dep: 0, nbv: cost,
    owner_unit_id: reg.owner_unit_id, location_unit_id: reg.owner_unit_id,
    condition_id: reg.condition_id ?? null, lifecycle_status: 'active',
    tag_status: 'untagged', verification_status: 'never_verified',
    is_opening_balance: reg.doc_type === 'OPN',
    attrs: JSON.stringify(reg.attrs ?? {}), remarks: reg.remarks ?? null, created_by: ctx.user.id,
  }).returning('*');

  await trx('assets.asset_ledger').insert({
    asset_id: asset.id, event: 'cost_set', tx_type: reg.doc_type, tx_id: reg.id,
    tx_ref_no: assetNo, period_id: period.id, debit: cost, opening_nbv: 0, closing_nbv: cost,
    posted_at: trx.raw('now()'), posted_by: ctx.user.id,
  });
  await trx('assets.registration').where({ id: reg.id }).update({ asset_id: asset.id });
  // Documents attached to the registration (title deed, log book…) follow the asset.
  const copied = await trx.raw(
    `INSERT INTO platform.attachment (owner_type, owner_id, doc_type, doc_number, issued_on, expires_on, file_id, version, uploaded_by)
     SELECT 'asset', ?, doc_type, doc_number, issued_on, expires_on, file_id, version, uploaded_by
       FROM platform.attachment WHERE owner_type = 'registration' AND owner_id = ? AND voided_at IS NULL
     RETURNING id, doc_type, file_id`,
    [asset.id, reg.id],
  );
  for (const row of copied.rows as { id: string; doc_type: string; file_id: string }[]) {
    await audit(trx, ctx, { action: 'create', objectType: 'attachment', objectId: row.id, after: { ownerType: 'asset', ownerId: asset.id, docType: row.doc_type, fileId: row.file_id, copiedFromRegistration: reg.id } });
  }
  // A tag is requested by whoever needs it (Actions → Request a tag), not created on the approver's behalf.
  return asset.id;
}

// ── movement (MOV) ────────────────────────────────────────────────────────────
export interface MovementLine { assetId: string; toUnitId: string }
export interface MovementInput {
  movedOn?: string;
  reasonId?: string | null;
  notes?: string | null;
  lines: MovementLine[];
}

export async function createMovement(db: Db, ctx: Ctx, input: MovementInput) {
  if (!input.lines.length) throw badRequest('At least one asset line is required');
  const [mov] = await db('assets.movement').insert({
    state: 'draft', moved_on: input.movedOn ?? db.raw('current_date'),
    reason_id: input.reasonId ?? null, notes: input.notes ?? null, created_by: ctx.user.id,
  }).returning('*');
  await db('assets.movement_line').insert(input.lines.map((l) => ({
    movement_id: mov.id, asset_id: l.assetId, to_unit_id: l.toUnitId, from_unit_id: null,
  })));
  await audit(db, ctx, { action: 'create', objectType: 'movement', objectId: mov.id, after: mov });
  return mov;
}

export async function postMovement(trx: Trx, movId: string, ctx: Ctx): Promise<void> {
  const period = await requireOpenPeriod(trx);
  const lines = await trx('assets.movement_line').where({ movement_id: movId });
  for (const line of lines) {
    const asset = await trx('assets.asset').where({ id: line.asset_id }).forUpdate().first();
    if (!asset) throw notFound(`Asset ${line.asset_id}`);
    if (!['active', 'under_maintenance'].includes(asset.lifecycle_status))
      throw invalidState(`Asset ${asset.asset_no} cannot be moved in its current status`);
    await trx('assets.movement_line').where({ id: line.id }).update({ from_unit_id: asset.location_unit_id });
    await trx('assets.asset').where({ id: asset.id }).update({
      location_unit_id: line.to_unit_id, updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
    });
    await trx('assets.asset_ledger').insert({
      asset_id: asset.id, event: 'location_change', tx_type: 'MOV', tx_id: movId,
      period_id: period.id, field_name: 'location_unit_id',
      old_value_json: JSON.stringify(asset.location_unit_id), new_value_json: JSON.stringify(line.to_unit_id),
      posted_at: trx.raw('now()'), posted_by: ctx.user.id,
    });
  }
}

// ── transfer (TRF) ────────────────────────────────────────────────────────────
export interface TransferLine { assetId: string; toLocationId?: string | null; toCustodianId?: string | null }
export interface TransferInput {
  fromDeptId: string;
  toDeptId: string;
  transferredOn?: string;
  reasonId?: string | null;
  notes?: string | null;
  lines: TransferLine[];
}

export async function createTransfer(db: Db, ctx: Ctx, input: TransferInput) {
  if (!input.lines.length) throw badRequest('At least one asset line is required');
  if (input.fromDeptId === input.toDeptId) throw badRequest('From and to departments must differ');
  const [trn] = await db('assets.transfer').insert({
    state: 'draft', from_dept_id: input.fromDeptId, to_dept_id: input.toDeptId,
    transferred_on: input.transferredOn ?? db.raw('current_date'),
    reason_id: input.reasonId ?? null, notes: input.notes ?? null, created_by: ctx.user.id,
  }).returning('*');
  await db('assets.transfer_line').insert(input.lines.map((l) => ({
    transfer_id: trn.id, asset_id: l.assetId,
    to_location_id: l.toLocationId ?? null, to_custodian_id: l.toCustodianId ?? null,
  })));
  await audit(db, ctx, { action: 'create', objectType: 'transfer', objectId: trn.id, after: trn });
  return trn;
}

/**
 * Hold a transfer's assets while it is in approval, so they cannot be signed
 * out, disposed or transferred twice. Reverted if it is returned or rejected.
 */
export async function setAssetsInTransfer(trx: Trx, trnId: string, userId: string | null): Promise<void> {
  const lines = await trx('assets.transfer_line').where({ transfer_id: trnId });
  for (const line of lines) {
    const asset = await trx('assets.asset').where({ id: line.asset_id }).forUpdate().first('id', 'asset_no', 'lifecycle_status');
    if (!asset) throw notFound('Asset');
    if (asset.lifecycle_status === 'in_transfer') continue; // resubmitted
    if (asset.lifecycle_status !== 'active') {
      throw invalidState(`Asset ${asset.asset_no} is ${asset.lifecycle_status.replace(/_/g, ' ')} and cannot be transferred`);
    }
    await trx('assets.asset').where({ id: asset.id }).update({
      lifecycle_status: 'in_transfer', updated_by: userId, row_version: trx.raw('row_version + 1'),
    });
  }
}

export async function postTransfer(trx: Trx, trnId: string, ctx: Ctx): Promise<void> {
  const period = await requireOpenPeriod(trx);
  const trn = await trx('assets.transfer').where({ id: trnId }).forUpdate().first();
  if (!trn) throw notFound('Transfer');
  const lines = await trx('assets.transfer_line').where({ transfer_id: trnId });
  for (const line of lines) {
    const asset = await trx('assets.asset').where({ id: line.asset_id }).forUpdate().first();
    if (!asset) throw notFound(`Asset ${line.asset_id}`);
    if (asset.lifecycle_status !== 'in_transfer')
      throw invalidState(`Asset ${asset.asset_no} is not in in_transfer state`);
    await trx('assets.asset').where({ id: asset.id }).update({
      owner_unit_id: trn.to_dept_id,
      location_unit_id: line.to_location_id ?? trn.to_dept_id,
      custodian_id: line.to_custodian_id ?? null,
      lifecycle_status: 'active', updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
    });
    await moveAssetLeases(trx, asset.id, trn.to_dept_id);
    await trx('assets.asset_ledger').insert({
      asset_id: asset.id, event: 'owner_change', tx_type: 'TRF', tx_id: trnId,
      period_id: period.id, field_name: 'owner_unit_id',
      old_value_json: JSON.stringify(asset.owner_unit_id), new_value_json: JSON.stringify(trn.to_dept_id),
      posted_at: trx.raw('now()'), posted_by: ctx.user.id,
    });
  }
}

// ── custody change (ASG / HOV) ────────────────────────────────────────────────
export interface CustodyInput {
  docType: 'ASG' | 'HOV';
  fromCustodianId?: string | null;
  toCustodianId: string;
  locationUnitId?: string | null;
  notes?: string | null;
  assetIds: string[];
}

export async function createCustodyChange(db: Db, ctx: Ctx, input: CustodyInput) {
  if (!input.assetIds.length) throw badRequest('At least one asset is required');
  const [cc] = await db('assets.custody_change').insert({
    doc_type: input.docType, state: 'draft',
    from_custodian_id: input.fromCustodianId ?? null, to_custodian_id: input.toCustodianId,
    location_unit_id: input.locationUnitId ?? null, notes: input.notes ?? null, created_by: ctx.user.id,
  }).returning('*');
  await db('assets.custody_line').insert(input.assetIds.map((id) => ({ custody_change_id: cc.id, asset_id: id })));
  await audit(db, ctx, { action: 'create', objectType: 'custody_change', objectId: cc.id, after: cc });
  return cc;
}

export async function postCustodyChange(trx: Trx, ccId: string, ctx: Ctx): Promise<void> {
  const period = await requireOpenPeriod(trx);
  const cc = await trx('assets.custody_change').where({ id: ccId }).forUpdate().first();
  if (!cc) throw notFound('Custody change');
  const lines = await trx('assets.custody_line').where({ custody_change_id: ccId });
  for (const line of lines) {
    const asset = await trx('assets.asset').where({ id: line.asset_id }).forUpdate().first();
    if (!asset) throw notFound(`Asset ${line.asset_id}`);
    await trx('assets.asset').where({ id: asset.id }).update({
      custodian_id: cc.to_custodian_id,
      location_unit_id: cc.location_unit_id ?? asset.location_unit_id,
      updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
    });
    await trx('assets.asset_ledger').insert({
      asset_id: asset.id, event: 'custody_change', tx_type: cc.doc_type, tx_id: ccId,
      period_id: period.id, field_name: 'custodian_id',
      old_value_json: JSON.stringify(asset.custodian_id), new_value_json: JSON.stringify(cc.to_custodian_id),
      posted_at: trx.raw('now()'), posted_by: ctx.user.id,
    });
  }
}

// ── disposal (DSP) ────────────────────────────────────────────────────────────
export interface DisposalInput {
  assetId: string; reasonId?: string | null; methodId?: string | null;
  conditionAssessment?: string | null; boardSurveyRef?: string | null;
  marketValue?: string | null; expectedProceeds?: string | null;
  disposalDate?: string | null; notes?: string | null;
}

/** States in which a disposal or loss can still go on to post. `returned` counts: it can be resubmitted. */
const LIVE_REQUEST_STATES = ['draft', 'submitted', 'in_approval', 'returned', 'approved'];

/** An asset that is disposed or written off is gone: nothing may post against it again. */
function assertNotRetired(asset: { lifecycle_status: string }): void {
  if (['disposed', 'written_off'].includes(asset.lifecycle_status)) {
    throw invalidState(`Asset is already ${asset.lifecycle_status.replace(/_/g, ' ')}`);
  }
}

export async function createDisposal(db: Db, ctx: Ctx, input: DisposalInput) {
  const asset = await db('assets.asset').where({ id: input.assetId }).first();
  if (!asset) throw notFound('Asset');
  assertNotRetired(asset);
  const existing = await db('assets.disposal').where({ asset_id: input.assetId })
    .whereIn('state', LIVE_REQUEST_STATES).first();
  if (existing) throw conflict('A disposal request already exists for this asset');
  const [d] = await db('assets.disposal').insert({
    state: 'draft', asset_id: input.assetId,
    reason_id: input.reasonId ?? null, method_id: input.methodId ?? null,
    condition_assessment: input.conditionAssessment ?? null, board_survey_ref: input.boardSurveyRef ?? null,
    market_value: input.marketValue ?? null, expected_proceeds: input.expectedProceeds ?? null,
    disposal_date: input.disposalDate ?? null, created_by: ctx.user.id,
  }).returning('*');
  await audit(db, ctx, { action: 'create', objectType: 'disposal', objectId: d.id, after: d });
  return d;
}

/**
 * On submission: the asset is held for disposal. `userId` is whoever submitted (null if unknown).
 * Only an active asset can be held; one already held is this disposal being resubmitted.
 * Return, rejection and recall set the asset back to active, so a status they can't restore
 * (impaired, for one) is refused here rather than lost later.
 */
export async function markHeldForDisposal(trx: Trx, dispId: string, userId: string | null): Promise<void> {
  const d = await trx('assets.disposal').where({ id: dispId }).first();
  if (!d) throw notFound('Disposal');
  const asset = await trx('assets.asset').where({ id: d.asset_id }).forUpdate().first();
  if (!asset) throw notFound('Asset');
  if (asset.lifecycle_status === 'held_for_disposal') return; // resubmitted
  if (asset.lifecycle_status !== 'active') {
    throw invalidState(`An asset that is ${asset.lifecycle_status.replace(/_/g, ' ')} cannot be submitted for disposal`);
  }
  await trx('assets.asset').where({ id: d.asset_id }).update({
    lifecycle_status: 'held_for_disposal', updated_by: userId, row_version: trx.raw('row_version + 1'),
  });
}

export async function postDisposal(trx: Trx, dispId: string, actualProceeds: string | undefined, ctx: Ctx): Promise<void> {
  const period = await requireOpenPeriod(trx);
  const d = await trx('assets.disposal').where({ id: dispId }).forUpdate().first();
  if (!d) throw notFound('Disposal');
  const asset = await trx('assets.asset').where({ id: d.asset_id }).forUpdate().first();
  if (!asset) throw notFound('Asset');
  assertNotRetired(asset);
  const proceeds = Number(actualProceeds ?? d.expected_proceeds ?? 0);
  const gainLoss = proceeds - Number(asset.nbv);
  await trx('assets.disposal').where({ id: dispId }).update({
    actual_proceeds: proceeds, gain_loss: gainLoss, updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
  });
  await trx('assets.asset').where({ id: asset.id }).update({
    lifecycle_status: 'disposed', disposal_date: d.disposal_date ?? trx.raw('current_date'),
    disposal_proceeds: proceeds, nbv: 0, updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
  });
  await trx('assets.asset_ledger').insert({
    asset_id: asset.id, event: 'disposal', tx_type: 'DSP', tx_id: dispId,
    period_id: period.id, credit: Number(asset.nbv), opening_nbv: asset.nbv, closing_nbv: 0,
    notes: `Proceeds: ${proceeds}; Gain/loss: ${gainLoss}`, posted_at: trx.raw('now()'), posted_by: ctx.user.id,
  });
  await trx('tagging.asset_tag').where({ asset_id: asset.id, status: 'active' }).update({
    status: 'voided', voided_at: trx.raw('now()'), voided_by: ctx.user.id, void_reason: 'asset disposed',
  });
}

// ── loss / write-off (LOS) ────────────────────────────────────────────────────
export interface LossInput {
  assetId: string; incidentType: 'loss' | 'theft' | 'damage' | 'destruction';
  incidentDate: string; policeRef?: string | null; investigationRef?: string | null; notes?: string | null;
}

export async function createLoss(db: Db, ctx: Ctx, input: LossInput) {
  const asset = await db('assets.asset').where({ id: input.assetId }).first();
  if (!asset) throw notFound('Asset');
  assertNotRetired(asset);
  const existing = await db('assets.loss').where({ asset_id: input.assetId })
    .whereIn('state', LIVE_REQUEST_STATES).first();
  if (existing) throw conflict('A loss report already exists for this asset');
  const [l] = await db('assets.loss').insert({
    state: 'draft', asset_id: input.assetId, incident_type: input.incidentType,
    incident_date: input.incidentDate, police_ref: input.policeRef ?? null,
    investigation_ref: input.investigationRef ?? null, notes: input.notes ?? null, created_by: ctx.user.id,
  }).returning('*');
  await audit(db, ctx, { action: 'create', objectType: 'loss', objectId: l.id, after: l });
  return l;
}

export async function postLoss(trx: Trx, lossId: string, ctx: Ctx): Promise<void> {
  const period = await requireOpenPeriod(trx);
  const l = await trx('assets.loss').where({ id: lossId }).forUpdate().first();
  if (!l) throw notFound('Loss');
  const asset = await trx('assets.asset').where({ id: l.asset_id }).forUpdate().first();
  if (!asset) throw notFound('Asset');
  assertNotRetired(asset);
  await trx('assets.loss').where({ id: lossId }).update({
    nbv_at_loss: asset.nbv, updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
  });
  await trx('assets.asset').where({ id: asset.id }).update({
    lifecycle_status: 'written_off', nbv: 0, updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
  });
  await trx('assets.asset_ledger').insert({
    asset_id: asset.id, event: 'written_off', tx_type: 'LOS', tx_id: lossId,
    period_id: period.id, credit: Number(asset.nbv), opening_nbv: asset.nbv, closing_nbv: 0,
    notes: `Incident: ${l.incident_type} on ${l.incident_date}`, posted_at: trx.raw('now()'), posted_by: ctx.user.id,
  });
  await trx('tagging.asset_tag').where({ asset_id: asset.id, status: 'active' }).update({
    status: 'voided', voided_at: trx.raw('now()'), voided_by: ctx.user.id, void_reason: `written off: ${l.incident_type}`,
  });
}

// ── sign-out / return (SGO/SGI) ───────────────────────────────────────────────
export interface SignOutInput {
  assetId: string;
  borrowerId: string;
  purpose: string;
  expectedReturnDate: string;
  notes?: string | null;
}

/**
 * Departments whose people the caller may sign assets out to. Store-scoped
 * grants (departmental storekeepers) resolve to the store's owning department.
 */
async function borrowerScope(db: Db, ctx: Ctx): Promise<{ countyWide: boolean; unitIds: string[] }> {
  const s = scopeFor(ctx.user, 'assets.signout.create');
  if (s.countyWide) return { countyWide: true, unitIds: [] };
  const depts = new Set(s.departmentIds);
  for (const storeId of s.storeIds) {
    const d = await owningDepartment(db, storeId);
    if (d) depts.add(d);
  }
  const expanded = new Set<string>();
  for (const id of depts) for (const did of await descendantIds(db, id)) expanded.add(did);
  return { countyWide: false, unitIds: [...expanded] };
}

/** Active users the caller may pick as a borrower, limited to their scope. */
function borrowerQuery(db: Db, ctx: Ctx, scope: { countyWide: boolean; unitIds: string[] }) {
  return db('iam.users as u')
    .leftJoin('core.org_unit as ou', 'ou.id', 'u.home_unit_id')
    .where('u.status', 'active')
    .modify((qb) => {
      if (scope.countyWide) return;
      qb.where((w) => {
        w.where('u.id', ctx.user.id);
        if (scope.unitIds.length) {
          w.orWhereIn('u.home_unit_id', scope.unitIds).orWhereExists(
            db('iam.user_roles as r').whereRaw('r.user_id = u.id').whereNull('r.revoked_at')
              .whereRaw('r.scope_ids && ?::uuid[]', [scope.unitIds]),
          );
        }
      });
    });
}

/**
 * People search for the sign-out form. Returns only what the picker needs
 * (id, name, department) so sign-out creators need no user-admin rights.
 */
export interface BorrowerRow { id: string; full_name: string; job_title: string | null; department_name: string | null }

export async function listBorrowers(db: Db, ctx: Ctx, filter: { q?: string; limit?: number } = {}): Promise<BorrowerRow[]> {
  const scope = await borrowerScope(db, ctx);
  const limit = Math.min(filter.limit ?? 20, 50);
  return borrowerQuery(db, ctx, scope)
    .modify((qb) => {
      if (filter.q) qb.where((w) => w.whereILike('u.full_name', `%${filter.q}%`).orWhereILike('u.personal_no', `%${filter.q}%`));
    })
    .select('u.id', 'u.full_name', 'u.job_title', 'ou.name as department_name')
    .orderBy('u.full_name')
    .limit(limit);
}

/** A borrower in the caller's scope, or null. Database errors propagate (they abort the transaction). */
async function findBorrower(db: Db, ctx: Ctx, id: string): Promise<BorrowerRow | null> {
  const scope = await borrowerScope(db, ctx);
  const b = await borrowerQuery(db, ctx, scope).where('u.id', id)
    .first('u.id', 'u.full_name', 'u.job_title', 'ou.name as department_name');
  return b ?? null;
}

export async function getBorrower(db: Db, ctx: Ctx, id: string): Promise<BorrowerRow> {
  const b = await findBorrower(db, ctx, id);
  if (!b) throw notFound('Borrower');
  return b;
}

export async function createSignOut(db: Db, ctx: Ctx, input: SignOutInput) {
  const borrower = await findBorrower(db, ctx, input.borrowerId);
  if (!borrower) throw badRequest('Choose a borrower from your department.');
  const asset = await db('assets.asset').where({ id: input.assetId }).first();
  if (!asset) throw notFound('Asset');
  if (asset.lifecycle_status !== 'active') throw invalidState('Only active assets can be signed out');
  const [so] = await db('assets.signout').insert({
    asset_id: input.assetId, borrower_id: input.borrowerId,
    purpose: input.purpose, expected_return_date: input.expectedReturnDate,
    notes: input.notes ?? null, created_by: ctx.user.id,
  }).returning('*');
  await db('assets.asset').where({ id: input.assetId }).update({
    lifecycle_status: 'signed_out', updated_by: ctx.user.id, row_version: db.raw('row_version + 1'),
  });
  const period = await requireOpenPeriod(db);
  await db('assets.asset_ledger').insert({
    asset_id: input.assetId, event: 'signed_out', tx_type: 'SGO', tx_id: so.id,
    period_id: period.id, posted_at: db.raw('now()'), posted_by: ctx.user.id,
    notes: `Borrower: ${borrower.full_name}; Purpose: ${input.purpose}`,
  });
  await audit(db, ctx, { action: 'create', objectType: 'signout', objectId: so.id, after: so });
  return so;
}

export interface SignOutReturnInput {
  returnNotes?: string | null;
  returnedConditionId?: string | null;
}

/**
 * Limit sign-out rows to the caller's scope: the asset is owned by, or the borrower's home unit is in, one of the
 * caller's departments; or the caller created or borrowed it. County-wide roles see everything. Rows carry borrower
 * names, so this must match what the borrower search lets the caller see.
 */
function scopedSignOuts(db: Db, ctx: Ctx, scope: { countyWide: boolean; unitIds: string[] }) {
  return db('assets.signout').modify((q) => {
    if (scope.countyWide) return;
    q.where((w) => {
      w.where('assets.signout.created_by', ctx.user.id).orWhere('assets.signout.borrower_id', ctx.user.id);
      if (scope.unitIds.length) {
        w.orWhereExists(db('assets.asset as sa').whereRaw('sa.id = assets.signout.asset_id').whereIn('sa.owner_unit_id', scope.unitIds))
          .orWhereExists(db('iam.users as su').whereRaw('su.id = assets.signout.borrower_id').whereIn('su.home_unit_id', scope.unitIds));
      }
    });
  });
}

export async function returnSignOut(db: Db, ctx: Ctx, id: string, input: SignOutReturnInput) {
  const so = await scopedSignOuts(db, ctx, await borrowerScope(db, ctx)).where('assets.signout.id', id).first('assets.signout.*');
  if (!so) throw notFound('Sign-out');
  if (so.returned_at) throw invalidState('This sign-out has already been returned');
  await db('assets.signout').where({ id }).update({
    returned_at: db.raw('now()'), return_notes: input.returnNotes ?? null,
    returned_condition_id: input.returnedConditionId ?? null,
    updated_by: ctx.user.id, row_version: db.raw('row_version + 1'),
  });
  await db('assets.asset').where({ id: so.asset_id }).update({
    lifecycle_status: 'active', updated_by: ctx.user.id, row_version: db.raw('row_version + 1'),
  });
  const period = await requireOpenPeriod(db);
  await db('assets.asset_ledger').insert({
    asset_id: so.asset_id, event: 'returned', tx_type: 'SGI', tx_id: id,
    period_id: period.id, posted_at: db.raw('now()'), posted_by: ctx.user.id,
    notes: input.returnNotes ?? null,
  });
  await audit(db, ctx, { action: 'update', objectType: 'signout', objectId: id, after: { returned_at: 'now()', ...input } });
}

export async function listSignOuts(db: Db, ctx: Ctx, filter: { returned?: string; assetId?: string; page?: number; pageSize?: number } = {}) {
  const page = filter.page ?? 1;
  const pageSize = Math.min(filter.pageSize ?? 50, 200);
  const base = scopedSignOuts(db, ctx, await borrowerScope(db, ctx)).modify((q) => {
    if (filter.returned === 'true') q.whereNotNull('assets.signout.returned_at');
    else if (filter.returned === 'false') q.whereNull('assets.signout.returned_at');
    if (filter.assetId) q.where('assets.signout.asset_id', filter.assetId);
  });
  const [{ count }] = await base.clone().count('assets.signout.id as count');
  const rows = await base.clone()
    .leftJoin('assets.asset as a', 'a.id', 'assets.signout.asset_id')
    .leftJoin('iam.users as b', 'b.id', 'assets.signout.borrower_id')
    .select('assets.signout.*', 'a.asset_no', 'a.description as asset_description', 'b.full_name as borrower_name')
    .orderBy('assets.signout.signed_out_at', 'desc').limit(pageSize).offset((page - 1) * pageSize);
  return { data: rows, total: Number(count), page, pageSize, pages: Math.max(1, Math.ceil(Number(count) / pageSize)) };
}

export async function getSignOut(db: Db, ctx: Ctx, id: string) {
  const so = await scopedSignOuts(db, ctx, await borrowerScope(db, ctx)).where('assets.signout.id', id).first('assets.signout.*');
  if (!so) throw notFound('Sign-out');
  return so;
}

// ── routine maintenance log (RMN) ─────────────────────────────────────────────
export interface MaintenanceLogInput {
  assetId: string;
  maintenanceDate: string;
  description: string;
  cost?: string | null;
  contractor?: string | null;
  notes?: string | null;
}

export async function createMaintenanceLog(db: Db, ctx: Ctx, input: MaintenanceLogInput) {
  const asset = await db('assets.asset').where({ id: input.assetId }).first();
  if (!asset) throw notFound('Asset');
  const [ml] = await db('assets.maintenance_log').insert({
    asset_id: input.assetId, maintenance_date: input.maintenanceDate,
    description: input.description, cost: input.cost ?? null,
    contractor: input.contractor ?? null, notes: input.notes ?? null,
    created_by: ctx.user.id,
  }).returning('*');
  await audit(db, ctx, { action: 'create', objectType: 'maintenance_log', objectId: ml.id, after: ml });
  return ml;
}

export async function listMaintenanceLogs(db: Db, filter: { assetId?: string; page?: number; pageSize?: number } = {}) {
  const page = filter.page ?? 1;
  const pageSize = Math.min(filter.pageSize ?? 50, 200);
  const base = db('assets.maintenance_log as m').modify((q) => {
    if (filter.assetId) q.where('m.asset_id', filter.assetId);
  });
  const [{ count }] = await base.clone().count('m.id as count');
  const rows = await base.clone().leftJoin('assets.asset as a', 'a.id', 'm.asset_id')
    .select('m.*', 'a.asset_no', 'a.description as asset_description')
    .orderBy('m.maintenance_date', 'desc').limit(pageSize).offset((page - 1) * pageSize);
  return { data: rows, total: Number(count), page, pageSize, pages: Math.max(1, Math.ceil(Number(count) / pageSize)) };
}

// ── capitalisation (CAP) ───────────────────────────────────────────────────────
export interface CapitalisationLineInput {
  description: string;
  classCode: string;
  ownerUnitId?: string | null;
  amount: string;
  acquisitionDate?: string | null;
  sourceOfFundsId?: string | null;
}

export interface CapitalisationInput {
  projectRef?: string | null;
  capitalisationDate: string;
  notes?: string | null;
  lines: CapitalisationLineInput[];
}

export async function createCapitalisation(db: Db, ctx: Ctx, input: CapitalisationInput) {
  if (!input.lines.length) throw badRequest('At least one line is required');
  for (const l of input.lines) await assertCodeValue(db, 'source_of_funds', l.sourceOfFundsId, 'source of funds');
  const [cap] = await db('assets.capitalisation').insert({
    state: 'draft', project_ref: input.projectRef ?? null,
    capitalisation_date: input.capitalisationDate, notes: input.notes ?? null,
    created_by: ctx.user.id,
  }).returning('*');
  await db('assets.capitalisation_line').insert(input.lines.map((l) => ({
    capitalisation_id: cap.id, description: l.description,
    class_code: l.classCode, owner_unit_id: l.ownerUnitId ?? null,
    amount: l.amount, acquisition_date: l.acquisitionDate ?? null,
    source_of_funds_id: l.sourceOfFundsId ?? null,
  })));
  await audit(db, ctx, { action: 'create', objectType: 'capitalisation', objectId: cap.id, after: cap });
  return cap;
}

export async function getCapitalisation(db: Db, id: string) {
  const cap = await db('assets.capitalisation').where({ id }).first();
  if (!cap) throw notFound('Capitalisation');
  const lines = await db('assets.capitalisation_line').where({ capitalisation_id: id });
  return { ...cap, lines };
}

export async function listCapitalisations(db: Db, filter: { state?: string; page?: number; pageSize?: number } = {}) {
  const page = filter.page ?? 1;
  const pageSize = Math.min(filter.pageSize ?? 50, 200);
  const base = db('assets.capitalisation as c').modify((q) => {
    if (filter.state) q.where('c.state', filter.state);
  });
  const [{ count }] = await base.clone().count('c.id as count');
  const rows = await base.clone().select('c.*', workflowInstanceOf(db, 'CAP', 'c')).orderBy('c.created_at', 'desc').limit(pageSize).offset((page - 1) * pageSize);
  return { data: rows, total: Number(count), page, pageSize, pages: Math.max(1, Math.ceil(Number(count) / pageSize)) };
}

export async function postCapitalisation(trx: Trx, capId: string, ctx: Ctx): Promise<void> {
  const cap = await trx('assets.capitalisation').where({ id: capId }).forUpdate().first();
  if (!cap) throw notFound('Capitalisation');
  const lines = await trx('assets.capitalisation_line').where({ capitalisation_id: capId });
  for (const line of lines) {
    if (!ASSET_CLASSES.includes(line.class_code as AssetClass)) throw badRequest(`Unknown asset class: ${line.class_code}`);
    const ownerUnitId = line.owner_unit_id;
    if (!ownerUnitId) throw badRequest(`Line "${line.description}" is missing an owner unit`);
    const deptRow = await trx('core.org_unit').where({ id: ownerUnitId }).first('code');
    const deptCode = deptRow?.code ?? 'UNKNOWN';
    const year = new Date().getFullYear();
    const cost = Number(line.amount);
    const assetNo = await nextNumber(trx, 'ASSET', { CLASS: line.class_code, DEPT: deptCode, YEAR: year });
    const period = await requireOpenPeriod(trx);
    const [asset] = await trx('assets.asset').insert({
      asset_no: assetNo, class_code: line.class_code, description: line.description,
      acquisition_date: line.acquisition_date ?? cap.capitalisation_date,
      acquisition_cost: cost, accumulated_dep: 0, nbv: cost,
      source_of_funds_id: line.source_of_funds_id ?? null,
      owner_unit_id: ownerUnitId, location_unit_id: ownerUnitId,
      lifecycle_status: 'active', tag_status: 'untagged', verification_status: 'never_verified',
      attrs: JSON.stringify({}), created_by: ctx.user.id,
    }).returning('*');
    await trx('assets.asset_ledger').insert({
      asset_id: asset.id, event: 'cost_set', tx_type: 'CAP', tx_id: capId,
      tx_ref_no: assetNo, period_id: period.id, debit: cost, opening_nbv: 0, closing_nbv: cost,
      posted_at: trx.raw('now()'), posted_by: ctx.user.id,
    });
    await trx('assets.capitalisation_line').where({ id: line.id }).update({ asset_id: asset.id });
  }
}

// ── owner change (OWN) ─────────────────────────────────────────────────────────
export interface OwnerChangeInput {
  assetId: string;
  toUnitId: string;
  reason: string;
  notes?: string | null;
}

export async function createOwnerChange(db: Db, ctx: Ctx, input: OwnerChangeInput) {
  const asset = await db('assets.asset').where({ id: input.assetId }).first();
  if (!asset) throw notFound('Asset');
  if (asset.lifecycle_status !== 'active') throw invalidState('Only active assets can have an owner change');
  const existing = await db('assets.owner_change').where({ asset_id: input.assetId })
    .whereIn('state', ['draft', 'submitted', 'in_approval', 'approved']).first();
  if (existing) throw conflict('A pending owner change already exists for this asset');
  const [oc] = await db('assets.owner_change').insert({
    state: 'draft', asset_id: input.assetId, from_unit_id: asset.owner_unit_id,
    to_unit_id: input.toUnitId, reason: input.reason, notes: input.notes ?? null,
    created_by: ctx.user.id,
  }).returning('*');
  await audit(db, ctx, { action: 'create', objectType: 'owner_change', objectId: oc.id, after: oc });
  return oc;
}

export async function postOwnerChange(trx: Trx, id: string, ctx: Ctx): Promise<void> {
  const period = await requireOpenPeriod(trx);
  const oc = await trx('assets.owner_change').where({ id }).forUpdate().first();
  if (!oc) throw notFound('Owner change');
  const asset = await trx('assets.asset').where({ id: oc.asset_id }).forUpdate().first();
  if (!asset) throw notFound('Asset');
  await trx('assets.asset').where({ id: asset.id }).update({
    owner_unit_id: oc.to_unit_id, updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
  });
  await moveAssetLeases(trx, asset.id, oc.to_unit_id);
  await trx('assets.asset_ledger').insert({
    asset_id: asset.id, event: 'owner_change', tx_type: 'OWN', tx_id: id,
    period_id: period.id, field_name: 'owner_unit_id',
    old_value_json: JSON.stringify(asset.owner_unit_id), new_value_json: JSON.stringify(oc.to_unit_id),
    posted_at: trx.raw('now()'), posted_by: ctx.user.id,
  });
}

export async function listOwnerChanges(db: Db, filter: { state?: string; assetId?: string; page?: number; pageSize?: number } = {}) {
  const page = filter.page ?? 1;
  const pageSize = Math.min(filter.pageSize ?? 50, 200);
  const base = db('assets.owner_change as o').modify((q) => {
    if (filter.state) q.where('o.state', filter.state);
    if (filter.assetId) q.where('o.asset_id', filter.assetId);
  });
  const [{ count }] = await base.clone().count('o.id as count');
  const rows = await base.clone().leftJoin('assets.asset as a', 'a.id', 'o.asset_id')
    .leftJoin('core.org_unit as fu', 'fu.id', 'o.from_unit_id').leftJoin('core.org_unit as tu', 'tu.id', 'o.to_unit_id')
    .select('o.*', 'a.asset_no', 'a.description as asset_description', 'fu.name as from_unit_name', 'tu.name as to_unit_name', workflowInstanceOf(db, 'OWN', 'o'))
    .orderBy('o.created_at', 'desc').limit(pageSize).offset((page - 1) * pageSize);
  return { data: rows, total: Number(count), page, pageSize, pages: Math.max(1, Math.ceil(Number(count) / pageSize)) };
}

export async function getOwnerChange(db: Db, id: string) {
  const oc = await db('assets.owner_change').where({ id }).first();
  if (!oc) throw notFound('Owner change');
  return oc;
}

// ── lease (LSE) ────────────────────────────────────────────────────────────────
const LEASE_PERM = 'assets.registration.create';

export interface LeaseInput {
  leaseType: 'in' | 'out';
  assetId?: string | null;
  ownerUnitId?: string | null;
  lessorName?: string | null;
  lesseeName?: string | null;
  startDate: string;
  endDate?: string | null;
  annualRent?: string | null;
  description: string;
  notes?: string | null;
}

export async function createLease(db: Db, ctx: Ctx, input: LeaseInput) {
  let ownerUnitId = input.ownerUnitId ?? null;
  if (input.assetId) {
    const asset = await db('assets.asset').where({ id: input.assetId }).first();
    if (!asset) throw notFound('Asset');
    if (ownerUnitId && ownerUnitId !== asset.owner_unit_id) {
      throw badRequest('The department must be the department that owns the asset');
    }
    ownerUnitId = asset.owner_unit_id;
  }
  if (!ownerUnitId) throw badRequest('Choose the department that owns this lease');
  await checkLeaseAccess(db, ctx, LEASE_PERM, ownerUnitId);

  const [lease] = await db('assets.lease').insert({
    state: 'draft', lease_type: input.leaseType, asset_id: input.assetId ?? null,
    owner_unit_id: ownerUnitId,
    lessor_name: input.lessorName ?? null, lessee_name: input.lesseeName ?? null,
    start_date: input.startDate, end_date: input.endDate ?? null,
    annual_rent: input.annualRent ?? null, description: input.description,
    notes: input.notes ?? null, created_by: ctx.user.id,
  }).returning('*');
  await audit(db, ctx, { action: 'create', objectType: 'lease', objectId: lease.id, after: lease });
  return lease;
}

export async function listLeases(db: Db, ctx: Ctx, filter: { state?: string; leaseType?: string; page?: number; pageSize?: number } = {}) {
  const page = filter.page ?? 1;
  const pageSize = Math.min(filter.pageSize ?? 50, 200);
  const base = db('assets.lease as l').modify((q) => {
    if (filter.state) q.where('l.state', filter.state);
    if (filter.leaseType) q.where('l.lease_type', filter.leaseType);
  });
  await scopeLeases(db, ctx, LEASE_PERM, base, 'l.owner_unit_id');
  const [{ count }] = await base.clone().count('l.id as count');
  const rows = await base
    .leftJoin('core.org_unit as ou', 'ou.id', 'l.owner_unit_id')
    .select('l.*', 'ou.name as owner_unit_name')
    .orderBy('l.created_at', 'desc').limit(pageSize).offset((page - 1) * pageSize);
  return { data: rows, total: Number(count), page, pageSize, pages: Math.max(1, Math.ceil(Number(count) / pageSize)) };
}

export async function getLease(db: Db, ctx: Ctx, id: string) {
  const lease = await db('assets.lease as l')
    .leftJoin('core.org_unit as ou', 'ou.id', 'l.owner_unit_id')
    .select('l.*', 'ou.name as owner_unit_name')
    .where('l.id', id).first();
  if (!lease) throw notFound('Lease');
  await checkLeaseAccess(db, ctx, LEASE_PERM, lease.owner_unit_id);
  return lease;
}

export async function postLease(trx: Trx, id: string, ctx: Ctx): Promise<void> {
  const lease = await trx('assets.lease').where({ id }).forUpdate().first();
  if (!lease) throw notFound('Lease');
  if (lease.lease_type === 'out' && lease.asset_id) {
    const period = await requireOpenPeriod(trx);
    const asset = await trx('assets.asset').where({ id: lease.asset_id }).forUpdate().first();
    if (asset) {
      await trx('assets.asset').where({ id: lease.asset_id }).update({
        lifecycle_status: 'signed_out', updated_by: ctx.user.id, row_version: trx.raw('row_version + 1'),
      });
      await trx('assets.asset_ledger').insert({
        asset_id: lease.asset_id, event: 'leased_out', tx_type: 'LSE', tx_id: id,
        period_id: period.id, posted_at: trx.raw('now()'), posted_by: ctx.user.id,
        notes: `Leased to: ${lease.lessee_name ?? 'unknown'}; Start: ${lease.start_date}`,
      });
    }
  }
}
