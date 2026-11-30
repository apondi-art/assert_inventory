import { z } from 'zod';
import { api } from '../../platform/http.js';
import { db } from '../../platform/db.js';
import { idParam } from '../../platform/schemas.js';
import * as svc from './legal.service.js';
import { MAX_SERIALS_PER_LINE } from '../inventory/serials.js';
import { registerDataset, deptScope, deptTreeScope } from '../reporting/datasets.js';

const a = api('/legal');
export const legalRouter = a.router;

// ── Leases ─────────────────────────────────────────────────────────────────

a.get('/leases', {
  summary: 'List leases',
  permission: 'registers.legal.view',
  handler: ({ ctx }) => svc.listLeases(db, ctx),
});

a.get('/leases/:id', {
  summary: 'Lease detail',
  permission: 'registers.legal.view',
  params: idParam,
  handler: ({ ctx, params }) => svc.getLease(db, ctx, params.id),
});

a.post('/leases/:id/payment-schedule', {
  summary: 'Generate lease payment schedule',
  permission: 'registers.legal.create',
  params: idParam,
  handler: ({ ctx, params }) => svc.generatePaymentSchedule(db, ctx, params.id),
});

a.post('/leases/:id/payments/:paymentId/record', {
  summary: 'Record a lease payment',
  permission: 'registers.legal.create',
  params: z.object({ id: z.string().uuid(), paymentId: z.string().uuid() }),
  body: z.object({
    paidOn: z.string(),
    paymentRef: z.string().trim().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => db.transaction((trx) => svc.recordLeasePayment(trx, ctx, params.id, params.paymentId, body)),
});

// ── Guarantees ─────────────────────────────────────────────────────────────

a.get('/guarantees', {
  summary: 'List guarantees',
  permission: 'registers.legal.view',
  handler: ({ ctx }) => svc.listGuarantees(db, ctx),
});

a.get('/guarantees/:id', {
  summary: 'Guarantee detail',
  permission: 'registers.legal.view',
  params: idParam,
  handler: ({ ctx, params }) => svc.getGuarantee(db, ctx, params.id),
});

a.post('/guarantees', {
  summary: 'Create guarantee',
  permission: 'registers.legal.create',
  body: z.object({
    description: z.string().trim().min(2),
    beneficiaryName: z.string().trim().min(2),
    guaranteeRef: z.string().trim().optional().nullable(),
    amount: z.number().positive(),
    ratePct: z.number().min(0).optional(),
    startDate: z.string(),
    expiryDate: z.string(),
    ownerUnitId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => svc.createGuarantee(db, body, ctx.user.id),
});

a.post('/guarantees/:id/accrue', {
  summary: 'Accrue interest on guarantee',
  permission: 'registers.legal.create',
  params: idParam,
  body: z.object({
    amount: z.number().positive(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => svc.accrueInterest(db, params.id, body, ctx.user.id),
});

a.post('/guarantees/:id/expire', {
  summary: 'Mark guarantee as expired',
  permission: 'registers.legal.create',
  params: idParam,
  handler: ({ ctx, params }) => svc.expireGuarantee(db, params.id, ctx.user.id),
});

a.post('/guarantees/:id/call', {
  summary: 'Mark guarantee as called',
  permission: 'registers.legal.create',
  params: idParam,
  handler: ({ ctx, params }) => svc.callGuarantee(db, params.id, ctx.user.id),
});

// ── Litigation ─────────────────────────────────────────────────────────────

a.get('/litigations', {
  summary: 'List litigations',
  permission: 'registers.legal.view',
  handler: ({ ctx }) => svc.listLitigations(db, ctx),
});

a.get('/litigations/:id', {
  summary: 'Litigation detail',
  permission: 'registers.legal.view',
  params: idParam,
  handler: ({ ctx, params }) => svc.getLitigation(db, ctx, params.id),
});

a.post('/litigations', {
  summary: 'Create litigation',
  permission: 'registers.legal.create',
  body: z.object({
    caseRef: z.string().trim().min(1),
    description: z.string().trim().min(2),
    plaintiff: z.string().trim().min(2),
    defendant: z.string().trim().optional(),
    claimAmount: z.number().min(0),
    nextHearingDate: z.string().optional().nullable(),
    ownerUnitId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => svc.createLitigation(db, body, ctx.user.id),
});

a.post('/litigations/:id/hearings', {
  summary: 'Add hearing to litigation',
  permission: 'registers.legal.create',
  params: idParam,
  body: z.object({
    hearingDate: z.string(),
    outcome: z.string().trim().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => svc.addHearing(db, params.id, body, ctx.user.id),
});

a.post('/litigations/:id/costs', {
  summary: 'Record litigation cost',
  permission: 'registers.legal.create',
  params: idParam,
  body: z.object({
    costDate: z.string().optional(),
    amount: z.number().positive(),
    description: z.string().trim().min(1),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => svc.recordCost(db, params.id, body, ctx.user.id),
});

a.post('/litigations/:id/close', {
  summary: 'Close litigation case',
  permission: 'registers.legal.create',
  params: idParam,
  body: z.object({
    status: z.enum(['settled', 'dismissed', 'won', 'lost', 'withdrawn']),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => svc.closeCase(db, params.id, body, ctx.user.id),
});

// ── Stock Losses ───────────────────────────────────────────────────────────

a.get('/stock-losses', {
  summary: 'List stock losses',
  permission: 'registers.legal.view',
  handler: ({ ctx }) => svc.listStockLosses(db, ctx),
});

a.get('/stock-losses/:id', {
  summary: 'Stock loss detail',
  permission: 'registers.legal.view',
  params: idParam,
  handler: ({ ctx, params }) => svc.getStockLoss(db, ctx, params.id),
});

a.post('/stock-losses', {
  summary: 'Create stock loss',
  permission: 'registers.legal.create',
  body: z.object({
    storeId: z.string().uuid(),
    variantId: z.string().uuid(),
    lossDate: z.string().optional(),
    lossType: z.enum(['damage', 'expiry', 'theft', 'shortage', 'other']),
    quantity: z.number().positive(),
    policeRef: z.string().trim().optional().nullable(),
    ownerUnitId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
    /** Serial-tracked items: the recorded units written off. */
    serialNos: z.array(z.string().trim().max(100)).max(MAX_SERIALS_PER_LINE).optional(),
  }),
  handler: ({ ctx, body }) => svc.createStockLoss(db, body, ctx.user.id),
});

a.post('/stock-losses/:id/approve', {
  summary: 'Approve stock loss write-off',
  permission: 'registers.legal.approve',
  params: idParam,
  handler: ({ ctx, params }) => svc.approveStockLoss(db, params.id, ctx.user.id),
});

a.post('/stock-losses/:id/reject', {
  summary: 'Reject stock loss',
  permission: 'registers.legal.approve',
  params: idParam,
  handler: ({ ctx, params }) => svc.rejectStockLoss(db, params.id, ctx.user.id),
});

// ── Datasets ───────────────────────────────────────────────────────────────

registerDataset({
  key: 'leases',
  label: 'Lease register',
  module: 'legal_registers',
  from: `assets.lease l LEFT JOIN core.org_unit ou ON ou.id = l.owner_unit_id`,
  viewPermission: 'registers.legal.view',
  pk: 'l.id',
  searchColumns: ['l.doc_no', 'l.description', 'l.lessor_name', 'l.lessee_name'],
  columns: [
    { key: 'doc_no', label: 'LSE no.', type: 'text', sql: "COALESCE(l.doc_no,'DRAFT')", width: 18 },
    { key: 'lease_type', label: 'Type', type: 'enum', sql: 'l.lease_type', enumValues: ['in', 'out'], width: 8 },
    { key: 'description', label: 'Description', type: 'text', sql: 'l.description', width: 34 },
    { key: 'owner_dept', label: 'Department', type: 'text', sql: 'ou.name', width: 26 },
    { key: 'lessor_name', label: 'Lessor', type: 'text', sql: "COALESCE(l.lessor_name,'—')", width: 26 },
    { key: 'lessee_name', label: 'Lessee', type: 'text', sql: "COALESCE(l.lessee_name,'—')", width: 26 },
    { key: 'start_date', label: 'Start', type: 'date', sql: 'l.start_date', width: 12 },
    { key: 'end_date', label: 'End', type: 'date', sql: 'l.end_date', width: 12 },
    { key: 'annual_rent', label: 'Annual rent (KES)', type: 'money', sql: 'l.annual_rent', width: 18 },
    { key: 'state', label: 'State', type: 'enum', sql: 'l.state', enumValues: ['draft', 'submitted', 'in_approval', 'approved', 'posted', 'returned', 'rejected', 'cancelled'], width: 10 },
  ],
  defaultColumns: ['doc_no', 'lease_type', 'description', 'owner_dept', 'lessor_name', 'lessee_name', 'start_date', 'end_date', 'annual_rent', 'state'],
  defaultSort: [{ field: 'end_date', dir: 'asc' }],
  dateFields: ['start_date', 'end_date'],
  scope: deptTreeScope('l.owner_unit_id', 'registers.legal.view'),
});

registerDataset({
  key: 'guarantees',
  label: 'Guarantees & indemnities',
  module: 'legal_registers',
  from: `legal.guarantee g LEFT JOIN core.org_unit ou ON ou.id = g.owner_unit_id`,
  viewPermission: 'registers.legal.view',
  pk: 'g.id',
  searchColumns: ['g.description', 'g.beneficiary_name', 'g.guarantee_ref'],
  columns: [
    { key: 'description', label: 'Description', type: 'text', sql: 'g.description', width: 34 },
    { key: 'beneficiary_name', label: 'Beneficiary', type: 'text', sql: 'g.beneficiary_name', width: 26 },
    { key: 'guarantee_ref', label: 'Ref', type: 'text', sql: "COALESCE(g.guarantee_ref,'—')", width: 18 },
    { key: 'owner_dept', label: 'Department', type: 'text', sql: 'ou.name', width: 26 },
    { key: 'amount', label: 'Original (KES)', type: 'money', sql: 'g.amount', width: 16 },
    { key: 'current_amount', label: 'Current (KES)', type: 'money', sql: 'g.current_amount', width: 16 },
    { key: 'start_date', label: 'Start', type: 'date', sql: 'g.start_date', width: 12 },
    { key: 'expiry_date', label: 'Expiry', type: 'date', sql: 'g.expiry_date', width: 12 },
    { key: 'state', label: 'State', type: 'enum', sql: 'g.state', enumValues: ['active', 'expired', 'called', 'cancelled'], width: 10 },
  ],
  defaultColumns: ['description', 'beneficiary_name', 'owner_dept', 'amount', 'current_amount', 'expiry_date', 'state'],
  defaultSort: [{ field: 'expiry_date', dir: 'asc' }],
  dateFields: ['start_date', 'expiry_date'],
  scope: deptScope('g.owner_unit_id', 'registers.legal.view'),
});

registerDataset({
  key: 'litigations',
  label: 'Litigation register',
  module: 'legal_registers',
  from: `legal.litigation lit LEFT JOIN core.org_unit ou ON ou.id = lit.owner_unit_id`,
  viewPermission: 'registers.legal.view',
  pk: 'lit.id',
  searchColumns: ['lit.case_ref', 'lit.description', 'lit.plaintiff'],
  columns: [
    { key: 'case_ref', label: 'Case ref', type: 'text', sql: 'lit.case_ref', width: 22 },
    { key: 'description', label: 'Description', type: 'text', sql: 'lit.description', width: 34 },
    { key: 'plaintiff', label: 'Plaintiff', type: 'text', sql: 'lit.plaintiff', width: 26 },
    { key: 'owner_dept', label: 'Department', type: 'text', sql: 'ou.name', width: 26 },
    { key: 'claim_amount', label: 'Claim (KES)', type: 'money', sql: 'lit.claim_amount', width: 16 },
    { key: 'legal_costs_to_date', label: 'Legal costs (KES)', type: 'money', sql: 'lit.legal_costs_to_date', width: 18 },
    { key: 'next_hearing_date', label: 'Next hearing', type: 'date', sql: 'lit.next_hearing_date', width: 14 },
    { key: 'status', label: 'Status', type: 'enum', sql: 'lit.status', enumValues: ['active', 'settled', 'dismissed', 'won', 'lost', 'withdrawn'], width: 12 },
  ],
  defaultColumns: ['case_ref', 'plaintiff', 'owner_dept', 'claim_amount', 'legal_costs_to_date', 'next_hearing_date', 'status'],
  defaultSort: [{ field: 'next_hearing_date', dir: 'asc' }],
  dateFields: ['next_hearing_date'],
  scope: deptScope('lit.owner_unit_id', 'registers.legal.view'),
});

registerDataset({
  key: 'stock_losses',
  label: 'Stock losses register',
  module: 'legal_registers',
  from: `legal.stock_loss sl
    JOIN inventory.store st ON st.id = sl.store_id
    JOIN inventory.item_variant v ON v.id = sl.variant_id
    JOIN inventory.item i ON i.id = v.item_id
    LEFT JOIN core.org_unit ou ON ou.id = sl.owner_unit_id`,
  viewPermission: 'registers.legal.view',
  pk: 'sl.id',
  searchColumns: ['i.name', 'v.name', 'st.name', 'sl.police_ref'],
  columns: [
    { key: 'store', label: 'Store', type: 'text', sql: 'st.name', width: 22 },
    { key: 'item', label: 'Item', type: 'text', sql: 'i.name', width: 26 },
    { key: 'variant', label: 'Variant', type: 'text', sql: 'v.name', width: 26 },
    { key: 'owner_dept', label: 'Department', type: 'text', sql: 'ou.name', width: 26 },
    { key: 'loss_date', label: 'Loss date', type: 'date', sql: 'sl.loss_date', width: 12 },
    { key: 'loss_type', label: 'Type', type: 'enum', sql: 'sl.loss_type', enumValues: ['damage', 'expiry', 'theft', 'shortage', 'other'], width: 12 },
    { key: 'quantity', label: 'Quantity', type: 'number', sql: 'sl.quantity', width: 10 },
    { key: 'unit_cost', label: 'Unit cost (KES)', type: 'money', sql: 'sl.unit_cost', width: 16 },
    { key: 'loss_value', label: 'Loss value (KES)', type: 'money', sql: 'sl.loss_value', width: 16 },
    { key: 'state', label: 'State', type: 'enum', sql: 'sl.state', enumValues: ['pending', 'approved', 'rejected'], width: 10 },
  ],
  defaultColumns: ['store', 'item', 'variant', 'loss_date', 'loss_type', 'quantity', 'loss_value', 'state'],
  defaultSort: [{ field: 'loss_date', dir: 'desc' }],
  dateFields: ['loss_date'],
  scope: deptScope('sl.owner_unit_id', 'registers.legal.view'),
});
