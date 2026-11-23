import { z } from 'zod';
import { db } from '../../platform/db.js';
import { api } from '../../platform/http.js';
import { idParam, pageQuery, moneyStr, dateStr } from '../../platform/schemas.js';
import * as svc from './assets.service.js';
import { getAssetHistory } from './history.js';
import { CLASS_DOCUMENTS, CLASS_FIELDS, CLASS_STANDARD_FIELDS, SUPPORTING_DOCUMENT } from './class-fields.js';

const a = api('/assets');
export const assetsRouter = a.router;

// ── asset register ────────────────────────────────────────────────────────────
a.get('/assets', {
  summary: 'Asset register', permission: 'assets.asset.view',
  query: z.object({
    classCode: z.string().optional(), ownerId: z.string().uuid().optional(),
    custodianId: z.string().uuid().optional(), lifecycleStatus: z.string().optional(),
    tagStatus: z.string().optional(), q: z.string().optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(200).default(50),
  }),
  handler: ({ ctx, query }) => svc.listAssets(db, ctx, query),
});

a.get('/assets/:id', {
  summary: 'Asset detail with ledger, tag and latest verification',
  permission: 'assets.asset.view', params: idParam,
  handler: async ({ ctx, params }) => ({ ...(await svc.getAsset(db, ctx, params.id)), can_attach_documents: await svc.mayAttachToAsset(db, ctx, params.id) }),
});

// Class-specific registration fields, so the form and the server share one list.
a.get('/class-fields', {
  summary: 'Extra registration fields for each asset class', permission: 'assets.asset.view',
  handler: () => Object.fromEntries(Object.keys(CLASS_FIELDS).map((c) => [c, { fields: CLASS_FIELDS[c], standard: CLASS_STANDARD_FIELDS[c], documents: [...(CLASS_DOCUMENTS[c] ?? []), SUPPORTING_DOCUMENT] }])),
});

a.get('/assets/:id/history', {
  summary: 'Everything that has happened to an asset, newest first',
  permission: 'assets.asset.view', params: idParam,
  handler: ({ ctx, params }) => getAssetHistory(db, ctx, params.id),
});

// ── registration documents ────────────────────────────────────────────────────
const regBody = z.object({
  docType: z.enum(['REG', 'OPN', 'TIN']),
  ownerUnitId: z.string().uuid(),
  classCode: z.string().trim().min(2).max(10),
  subCategoryId: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(2),
  serialNo: z.string().trim().optional().nullable(),
  make: z.string().trim().optional().nullable(),
  model: z.string().trim().optional().nullable(),
  yearOfPurchase: z.coerce.number().int().min(1900).max(2100).optional().nullable(),
  acquisitionDate: dateStr.optional().nullable(),
  commissionedDate: dateStr.optional().nullable(),
  sourceOfFundsId: z.string().uuid().optional().nullable(),
  modeOfAcquisitionId: z.string().uuid().optional().nullable(),
  acquisitionCost: moneyStr,
  conditionId: z.string().uuid().optional().nullable(),
  attrs: z.record(z.string(), z.unknown()).optional(),
  remarks: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

a.get('/registrations', {
  summary: 'Registration documents', permission: 'assets.registration.create',
  query: z.object({ state: z.string().optional(), docType: z.string().optional(), ...pageQuery.shape }),
  handler: ({ ctx, query }) => svc.listRegistrations(db, ctx, query),
});

a.post('/registrations', {
  summary: 'Start a registration', permission: 'assets.registration.create',
  body: regBody,
  handler: ({ ctx, body }) => db.transaction((trx) => svc.createRegistration(trx, ctx, body, { requireClassFields: true })),
});

a.patch('/registrations/:id', {
  summary: 'Edit a draft registration', permission: 'assets.registration.create',
  params: idParam, status: 204,
  body: regBody.partial().extend({ rowVersion: z.number().int() }),
  handler: async ({ ctx, params, body }) => {
    await db.transaction((trx) => svc.updateRegistration(trx, ctx, params.id, body));
  },
});

a.get('/registrations/:id', {
  summary: 'Registration document detail', permission: 'assets.registration.create',
  params: idParam,
  handler: ({ params }) => svc.getRegistration(db, params.id),
});

// ── movement (MOV) ────────────────────────────────────────────────────────────
const movLine = z.object({ assetId: z.string().uuid(), toUnitId: z.string().uuid() });

a.post('/movements', {
  summary: 'Create a movement (MOV)', permission: 'assets.movement.create',
  body: z.object({
    movedOn: dateStr.optional(),
    reasonId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
    lines: z.array(movLine).min(1),
  }),
  handler: ({ ctx, body }) => db.transaction((trx) => svc.createMovement(trx, ctx, body)),
});

// ── transfer (TRF) ────────────────────────────────────────────────────────────
a.post('/transfers', {
  summary: 'Create a transfer (TRF)', permission: 'assets.transfer.create',
  body: z.object({
    fromDeptId: z.string().uuid(),
    toDeptId: z.string().uuid(),
    transferredOn: dateStr.optional(),
    reasonId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
    lines: z.array(z.object({
      assetId: z.string().uuid(),
      toLocationId: z.string().uuid().optional().nullable(),
      toCustodianId: z.string().uuid().optional().nullable(),
    })).min(1),
  }),
  handler: ({ ctx, body }) => db.transaction((trx) => svc.createTransfer(trx, ctx, body)),
});

a.get('/transfers', {
  summary: 'Transfer documents', permission: 'assets.transfer.create',
  query: z.object({ state: z.string().optional(), ...pageQuery.shape }),
  handler: async ({ query }) => {
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 50, 200);
    const base = db('assets.transfer as t').modify((q) => { if (query.state) q.where('t.state', query.state); });
    const [{ count }] = await base.clone().count('t.id as count');
    const rows = await base.clone()
      .leftJoin('core.org_unit as fu', 'fu.id', 't.from_dept_id').leftJoin('core.org_unit as tu', 'tu.id', 't.to_dept_id')
      .select('t.*', 'fu.name as from_dept_name', 'tu.name as to_dept_name', svc.workflowInstanceOf(db, 'TRF', 't'))
      .orderBy('t.created_at', 'desc').limit(pageSize).offset((page - 1) * pageSize);
    return { data: rows, total: Number(count), page, pageSize, pages: Math.max(1, Math.ceil(Number(count) / pageSize)) };
  },
});

// ── custody change (ASG / HOV) ────────────────────────────────────────────────
a.post('/custody-changes', {
  summary: 'Assign or hand over assets (ASG/HOV)', permission: 'assets.custody.create',
  body: z.object({
    docType: z.enum(['ASG', 'HOV']),
    fromCustodianId: z.string().uuid().optional().nullable(),
    toCustodianId: z.string().uuid(),
    locationUnitId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
    assetIds: z.array(z.string().uuid()).min(1),
  }),
  handler: ({ ctx, body }) => db.transaction((trx) => svc.createCustodyChange(trx, ctx, body)),
});

// ── disposal (DSP) ────────────────────────────────────────────────────────────
a.post('/disposals', {
  summary: 'Create a disposal request (DSP)', permission: 'assets.disposal.create',
  body: z.object({
    assetId: z.string().uuid(),
    reasonId: z.string().uuid().optional().nullable(),
    methodId: z.string().uuid().optional().nullable(),
    conditionAssessment: z.string().trim().optional().nullable(),
    boardSurveyRef: z.string().trim().optional().nullable(),
    marketValue: moneyStr.optional().nullable(),
    expectedProceeds: moneyStr.optional().nullable(),
    disposalDate: dateStr.optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => db.transaction((trx) => svc.createDisposal(trx, ctx, body)),
});

a.get('/disposals', {
  summary: 'Disposal requests', permission: 'assets.disposal.create',
  query: z.object({ state: z.string().optional(), ...pageQuery.shape }),
  handler: async ({ query }) => {
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 50, 200);
    const base = db('assets.disposal as d').modify((q) => { if (query.state) q.where('d.state', query.state); });
    const [{ count }] = await base.clone().count('d.id as count');
    const rows = await base.clone().leftJoin('assets.asset as a', 'a.id', 'd.asset_id')
      .select('d.*', 'a.asset_no', 'a.description as asset_description', svc.workflowInstanceOf(db, 'DSP', 'd'))
      .orderBy('d.created_at', 'desc').limit(pageSize).offset((page - 1) * pageSize);
    return { data: rows, total: Number(count), page, pageSize, pages: Math.max(1, Math.ceil(Number(count) / pageSize)) };
  },
});

// ── loss (LOS) ────────────────────────────────────────────────────────────────
a.post('/losses', {
  summary: 'Report a loss, theft or damage (LOS)', permission: 'assets.loss.create',
  body: z.object({
    assetId: z.string().uuid(),
    incidentType: z.enum(['loss', 'theft', 'damage', 'destruction']),
    incidentDate: dateStr,
    policeRef: z.string().trim().optional().nullable(),
    investigationRef: z.string().trim().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => db.transaction((trx) => svc.createLoss(trx, ctx, body)),
});

a.get('/losses', {
  summary: 'Loss reports', permission: 'assets.loss.create',
  query: z.object({ state: z.string().optional(), assetId: z.string().uuid().optional(), ...pageQuery.shape }),
  handler: async ({ query }) => {
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 50, 200);
    const base = db('assets.loss as l').modify((q) => {
      if (query.state) q.where('l.state', query.state);
      if (query.assetId) q.where('l.asset_id', query.assetId);
    });
    const [{ count }] = await base.clone().count('l.id as count');
    const rows = await base.clone().leftJoin('assets.asset as a', 'a.id', 'l.asset_id')
      .select('l.*', 'a.asset_no', 'a.description as asset_description', svc.workflowInstanceOf(db, 'LOS', 'l'))
      .orderBy('l.created_at', 'desc').limit(pageSize).offset((page - 1) * pageSize);
    return { data: rows, total: Number(count), page, pageSize, pages: Math.max(1, Math.ceil(Number(count) / pageSize)) };
  },
});

// ── sign-out / return (SGO/SGI) ───────────────────────────────────────────────
a.post('/signouts', {
  summary: 'Create a sign-out (SGO)', permission: 'assets.signout.create',
  body: z.object({
    assetId: z.string().uuid(),
    borrowerId: z.string().uuid(),
    purpose: z.string().trim().min(2),
    expectedReturnDate: dateStr,
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => db.transaction((trx) => svc.createSignOut(trx, ctx, body)),
});

a.patch('/signouts/:id/return', {
  summary: 'Record asset return (SGI)', permission: 'assets.signout.create',
  params: idParam,
  body: z.object({
    returnNotes: z.string().trim().optional().nullable(),
    returnedConditionId: z.string().uuid().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => db.transaction((trx) => svc.returnSignOut(trx, ctx, params.id, body)),
});

a.get('/signouts', {
  summary: 'Sign-out list', permission: 'assets.signout.create',
  query: z.object({
    returned: z.enum(['true', 'false']).optional(),
    assetId: z.string().uuid().optional(),
    ...pageQuery.shape,
  }),
  handler: ({ ctx, query }) => svc.listSignOuts(db, ctx, query),
});

// People search for the sign-out form: id, name, job title and department only,
// scoped to the caller's departments, so creators need no iam.user.view.
a.get('/signouts/borrowers', {
  summary: 'Search people to sign an asset out to', permission: 'assets.signout.create',
  query: z.object({
    q: z.string().trim().max(100).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
  handler: ({ ctx, query }) => svc.listBorrowers(db, ctx, query),
});

a.get('/signouts/borrowers/:id', {
  summary: 'One borrower (for showing a chosen name)', permission: 'assets.signout.create',
  params: idParam,
  handler: ({ ctx, params }) => svc.getBorrower(db, ctx, params.id),
});

a.get('/signouts/:id', {
  summary: 'Sign-out detail', permission: 'assets.signout.create',
  params: idParam,
  handler: ({ ctx, params }) => svc.getSignOut(db, ctx, params.id),
});

// ── routine maintenance log (RMN) ─────────────────────────────────────────────
a.post('/maintenance-logs', {
  summary: 'Create a maintenance log entry (RMN)', permission: 'assets.registration.create',
  body: z.object({
    assetId: z.string().uuid(),
    maintenanceDate: dateStr,
    description: z.string().trim().min(2),
    cost: moneyStr.optional().nullable(),
    contractor: z.string().trim().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => db.transaction((trx) => svc.createMaintenanceLog(trx, ctx, body)),
});

a.get('/maintenance-logs', {
  summary: 'Maintenance log entries', permission: 'assets.registration.create',
  query: z.object({ assetId: z.string().uuid().optional(), ...pageQuery.shape }),
  handler: ({ query }) => svc.listMaintenanceLogs(db, query),
});

// ── capitalisation (CAP) ──────────────────────────────────────────────────────
const capLine = z.object({
  description: z.string().trim().min(2),
  classCode: z.string().trim().min(2).max(10),
  ownerUnitId: z.string().uuid().optional().nullable(),
  amount: moneyStr,
  acquisitionDate: dateStr.optional().nullable(),
  sourceOfFundsId: z.string().uuid().optional().nullable(),
});

a.post('/capitalisations', {
  summary: 'Create a capitalisation document (CAP)', permission: 'assets.registration.create',
  body: z.object({
    projectRef: z.string().trim().optional().nullable(),
    capitalisationDate: dateStr,
    notes: z.string().trim().optional().nullable(),
    lines: z.array(capLine).min(1),
  }),
  handler: ({ ctx, body }) => db.transaction((trx) => svc.createCapitalisation(trx, ctx, body)),
});

a.get('/capitalisations', {
  summary: 'Capitalisation documents', permission: 'assets.registration.create',
  query: z.object({ state: z.string().optional(), ...pageQuery.shape }),
  handler: ({ query }) => svc.listCapitalisations(db, query),
});

a.get('/capitalisations/:id', {
  summary: 'Capitalisation document detail', permission: 'assets.registration.create',
  params: idParam,
  handler: ({ params }) => svc.getCapitalisation(db, params.id),
});

// ── owner change (OWN) ────────────────────────────────────────────────────────
a.post('/owner-changes', {
  summary: 'Create an owner change request (OWN)', permission: 'assets.transfer.create',
  body: z.object({
    assetId: z.string().uuid(),
    toUnitId: z.string().uuid(),
    reason: z.string().trim().min(2),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => db.transaction((trx) => svc.createOwnerChange(trx, ctx, body)),
});

a.get('/owner-changes', {
  summary: 'Owner change requests', permission: 'assets.transfer.create',
  query: z.object({ state: z.string().optional(), assetId: z.string().uuid().optional(), ...pageQuery.shape }),
  handler: ({ query }) => svc.listOwnerChanges(db, query),
});

a.get('/owner-changes/:id', {
  summary: 'Owner change detail', permission: 'assets.transfer.create',
  params: idParam,
  handler: ({ params }) => svc.getOwnerChange(db, params.id),
});

// ── lease (LSE) ───────────────────────────────────────────────────────────────
a.post('/leases', {
  summary: 'Create a lease record (LSE)', permission: 'assets.registration.create',
  body: z.object({
    leaseType: z.enum(['in', 'out']),
    assetId: z.string().uuid().optional().nullable(),
    ownerUnitId: z.string().uuid().optional().nullable(),
    lessorName: z.string().trim().optional().nullable(),
    lesseeName: z.string().trim().optional().nullable(),
    startDate: dateStr,
    endDate: dateStr.optional().nullable(),
    annualRent: moneyStr.optional().nullable(),
    description: z.string().trim().min(2),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => db.transaction((trx) => svc.createLease(trx, ctx, body)),
});

a.get('/leases', {
  summary: 'Lease records', permission: 'assets.registration.create',
  query: z.object({ state: z.string().optional(), leaseType: z.string().optional(), ...pageQuery.shape }),
  handler: ({ ctx, query }) => svc.listLeases(db, ctx, query),
});

a.get('/leases/:id', {
  summary: 'Lease detail', permission: 'assets.registration.create',
  params: idParam,
  handler: ({ ctx, params }) => svc.getLease(db, ctx, params.id),
});
