import type { Db } from '../../platform/db.js';
import type { Ctx } from '../../platform/context.js';
import { notFound, invalidState, badRequest, forbidden } from '../../platform/errors.js';
import { newId } from '../../utils/conventions.js';
import { scopeFor } from '../iam/permissions.js';
import { audit } from '../audit/audit.service.js';
import { scopeLeases, checkLeaseAccess } from '../assets/assets.service.js';
import { checkStockSerials, cleanSerials, writeOffSerials } from '../inventory/serials.js';

// ── Dept-scope helpers (registers.legal.view is a dept-scoped permission) ──

const LEGAL_PERM = 'registers.legal.view';

function applyLegalScope(q: ReturnType<Db['queryBuilder']>, ctx: Ctx, col: string): void {
  const s = scopeFor(ctx.user, LEGAL_PERM);
  if (s.countyWide) return;
  if (s.departmentIds.length) q.whereIn(col, s.departmentIds);
  else q.whereRaw('false');
}

function checkLegalAccess(ctx: Ctx, ownerUnitId: string | undefined | null): void {
  const s = scopeFor(ctx.user, LEGAL_PERM);
  if (s.countyWide || !ownerUnitId) return;
  if (!s.departmentIds.includes(ownerUnitId)) throw forbidden();
}

// ── Types ──────────────────────────────────────────────────────────────────

export interface LeaseRow {
  id: string;
  doc_no?: string;
  state: string;
  lease_type: string;
  asset_id?: string;
  owner_unit_id?: string | null;
  owner_unit_name?: string | null;
  lessor_name?: string;
  lessee_name?: string;
  start_date: string;
  end_date?: string;
  annual_rent?: string;
  description: string;
  notes?: string;
}

export interface LeasePaymentRow {
  id: string;
  lease_id: string;
  payment_no: number;
  due_date: string;
  amount: string;
  state: string;
  paid_on?: string;
  payment_ref?: string;
  notes?: string;
}

export interface LeaseDetail extends LeaseRow {
  payments: LeasePaymentRow[];
}

export interface GuaranteeRow {
  id: string;
  description: string;
  beneficiary_name: string;
  guarantee_ref?: string;
  amount: string;
  rate_pct: string;
  start_date: string;
  expiry_date: string;
  current_amount: string;
  state: string;
  owner_unit_id?: string;
  notes?: string;
}

export interface GuaranteeDetail extends GuaranteeRow {
  owner_unit_name?: string;
}

export interface GuaranteeInput {
  description: string;
  beneficiaryName: string;
  guaranteeRef?: string | null;
  amount: number;
  ratePct?: number;
  startDate: string;
  expiryDate: string;
  ownerUnitId?: string | null;
  notes?: string | null;
}

export interface LitigationRow {
  id: string;
  case_ref: string;
  description: string;
  plaintiff: string;
  defendant: string;
  claim_amount: string;
  next_hearing_date?: string;
  status: string;
  legal_costs_to_date: string;
  owner_unit_id?: string;
  notes?: string;
}

export interface LitigationHearing {
  id: string;
  litigation_id: string;
  hearing_date: string;
  outcome?: string;
  notes?: string;
}

export interface LitigationCost {
  id: string;
  litigation_id: string;
  cost_date: string;
  amount: string;
  description: string;
  notes?: string;
}

export interface LitigationDetail extends LitigationRow {
  owner_unit_name?: string;
  hearings: LitigationHearing[];
  costs: LitigationCost[];
}

export interface LitigationInput {
  caseRef: string;
  description: string;
  plaintiff: string;
  defendant?: string;
  claimAmount: number;
  nextHearingDate?: string | null;
  status?: string;
  ownerUnitId?: string | null;
  notes?: string | null;
}

export interface StockLossRow {
  id: string;
  store_id: string;
  variant_id: string;
  loss_date: string;
  loss_type: string;
  quantity: string;
  unit_cost: string;
  loss_value: string;
  state: string;
  police_ref?: string;
  owner_unit_id?: string;
  notes?: string;
}

export interface StockLossDetail extends StockLossRow {
  store_name?: string;
  item_name?: string;
  variant_name?: string;
  owner_unit_name?: string;
  unit_of_measure?: string;
}

export interface StockLossInput {
  storeId: string;
  variantId: string;
  lossDate?: string;
  lossType: string;
  quantity: number;
  unitCost?: number;
  policeRef?: string | null;
  ownerUnitId?: string | null;
  notes?: string | null;
  /** Serial-tracked items: the recorded units written off (see checkStockSerials). */
  serialNos?: string[];
}

// ── Leases ─────────────────────────────────────────────────────────────────
// Leases are scoped by assets.lease.owner_unit_id, expanded to sub-units.

const LEGAL_CREATE_PERM = 'registers.legal.create';

export async function listLeases(db: Db, ctx: Ctx): Promise<LeaseRow[]> {
  const q = db('assets.lease as l')
    .leftJoin('core.org_unit as ou', 'ou.id', 'l.owner_unit_id')
    .select('l.*', 'ou.name as owner_unit_name')
    .orderBy('l.end_date', 'asc');
  await scopeLeases(db, ctx, LEGAL_PERM, q, 'l.owner_unit_id');
  return q;
}

export async function getLease(db: Db, ctx: Ctx, id: string): Promise<LeaseDetail> {
  const row = await db('assets.lease as l')
    .leftJoin('core.org_unit as ou', 'ou.id', 'l.owner_unit_id')
    .select('l.*', 'ou.name as owner_unit_name')
    .where('l.id', id)
    .first();
  if (!row) throw notFound('Lease');
  await checkLeaseAccess(db, ctx, LEGAL_PERM, row.owner_unit_id);
  const payments = await db('legal.lease_payment')
    .where({ lease_id: id })
    .orderBy('payment_no', 'asc');
  return { ...row, payments };
}

export async function generatePaymentSchedule(db: Db, ctx: Ctx, leaseId: string): Promise<void> {
  const lease = await db('assets.lease').where({ id: leaseId }).first();
  if (!lease) throw notFound('Lease');
  await checkLeaseAccess(db, ctx, LEGAL_CREATE_PERM, lease.owner_unit_id);
  if (!lease.annual_rent || !lease.start_date || !lease.end_date) {
    throw badRequest('Lease must have annual_rent, start_date and end_date to generate a payment schedule');
  }

  const monthlyPayment = Math.round((Number(lease.annual_rent) / 12) * 100) / 100;

  // delete existing pending payments
  await db('legal.lease_payment').where({ lease_id: leaseId, state: 'pending' }).delete();

  // `date` columns arrive as 'YYYY-MM-DD', which Date parses as UTC midnight. Stay in UTC throughout:
  // local-time month arithmetic shifts every due date back a day on a host east of UTC (EAT).
  const start = new Date(lease.start_date);
  const end = new Date(lease.end_date);

  let paymentNo = 1;
  const rows = [];
  let current = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));

  while (current <= end) {
    // due date is last day of the month
    const dueDate = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + 1, 0));
    const dueDateStr = dueDate.toISOString().slice(0, 10);

    rows.push({
      id: newId(),
      lease_id: leaseId,
      payment_no: paymentNo++,
      due_date: dueDateStr,
      amount: monthlyPayment,
      state: 'pending',
      created_by: ctx.user.id,
    });

    current = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + 1, 1));
  }

  if (rows.length > 0) {
    await db('legal.lease_payment').insert(rows);
  }
}

export async function recordLeasePayment(
  db: Db,
  ctx: Ctx,
  leaseId: string,
  paymentId: string,
  input: { paidOn: string; paymentRef?: string | null; notes?: string | null },
): Promise<void> {
  const lease = await db('assets.lease').where({ id: leaseId }).first();
  if (!lease) throw notFound('Lease');
  await checkLeaseAccess(db, ctx, LEGAL_CREATE_PERM, lease.owner_unit_id);
  const payment = await db('legal.lease_payment').where({ id: paymentId, lease_id: leaseId }).first();
  if (!payment) throw notFound('Lease payment');
  if (payment.state === 'paid') throw invalidState('Payment has already been recorded as paid');

  const after = {
    state: 'paid',
    paid_on: input.paidOn,
    payment_ref: input.paymentRef ?? null,
    notes: input.notes ?? payment.notes,
  };
  await db('legal.lease_payment').where({ id: paymentId }).update(after);
  await audit(db, ctx, {
    action: 'update', objectType: 'lease_payment', objectId: paymentId,
    before: { state: payment.state, paid_on: payment.paid_on, payment_ref: payment.payment_ref, notes: payment.notes },
    after,
  });
}

// ── Guarantees ─────────────────────────────────────────────────────────────

export async function listGuarantees(db: Db, ctx: Ctx): Promise<GuaranteeRow[]> {
  const q = db('legal.guarantee as g')
    .leftJoin('core.org_unit as ou', 'ou.id', 'g.owner_unit_id')
    .select('g.*', 'ou.name as owner_unit_name')
    .orderBy('g.expiry_date', 'asc');
  applyLegalScope(q, ctx, 'g.owner_unit_id');
  return q;
}

export async function getGuarantee(db: Db, ctx: Ctx, id: string): Promise<GuaranteeDetail> {
  const row = await db('legal.guarantee as g')
    .leftJoin('core.org_unit as ou', 'ou.id', 'g.owner_unit_id')
    .select('g.*', 'ou.name as owner_unit_name')
    .where('g.id', id)
    .first();
  if (!row) throw notFound('Guarantee');
  checkLegalAccess(ctx, row.owner_unit_id);
  return row;
}

export async function createGuarantee(db: Db, input: GuaranteeInput, userId: string): Promise<{ id: string }> {
  const id = newId();
  await db('legal.guarantee').insert({
    id,
    description: input.description,
    beneficiary_name: input.beneficiaryName,
    guarantee_ref: input.guaranteeRef ?? null,
    amount: input.amount,
    rate_pct: input.ratePct ?? 0,
    start_date: input.startDate,
    expiry_date: input.expiryDate,
    current_amount: input.amount,
    owner_unit_id: input.ownerUnitId ?? null,
    notes: input.notes ?? null,
    created_by: userId,
    updated_by: userId,
  });
  return { id };
}

export async function accrueInterest(
  db: Db,
  id: string,
  input: { amount: number; notes?: string | null },
  userId: string,
): Promise<void> {
  const row = await db('legal.guarantee').where({ id }).first();
  if (!row) throw notFound('Guarantee');
  if (!['active'].includes(row.state)) throw invalidState('Can only accrue interest on an active guarantee');

  const newAmount = Number(row.current_amount) + Number(input.amount);
  await db('legal.guarantee').where({ id }).update({
    current_amount: newAmount,
    ...(input.notes ? { notes: input.notes } : {}),
    updated_by: userId,
    row_version: db.raw('row_version + 1'),
  });
}

export async function expireGuarantee(db: Db, id: string, userId: string): Promise<void> {
  const row = await db('legal.guarantee').where({ id }).first();
  if (!row) throw notFound('Guarantee');
  if (!['active'].includes(row.state)) throw invalidState('Only active guarantees can be expired');

  await db('legal.guarantee').where({ id }).update({
    state: 'expired',
    updated_by: userId,
    row_version: db.raw('row_version + 1'),
  });
}

export async function callGuarantee(db: Db, id: string, userId: string): Promise<void> {
  const row = await db('legal.guarantee').where({ id }).first();
  if (!row) throw notFound('Guarantee');
  if (!['active'].includes(row.state)) throw invalidState('Only active guarantees can be called');

  await db('legal.guarantee').where({ id }).update({
    state: 'called',
    updated_by: userId,
    row_version: db.raw('row_version + 1'),
  });
}

// ── Litigation ─────────────────────────────────────────────────────────────

export async function listLitigations(db: Db, ctx: Ctx): Promise<LitigationRow[]> {
  const q = db('legal.litigation as lit')
    .leftJoin('core.org_unit as ou', 'ou.id', 'lit.owner_unit_id')
    .select('lit.*', 'ou.name as owner_unit_name')
    .orderBy('lit.next_hearing_date', 'asc');
  applyLegalScope(q, ctx, 'lit.owner_unit_id');
  return q;
}

export async function getLitigation(db: Db, ctx: Ctx, id: string): Promise<LitigationDetail> {
  const row = await db('legal.litigation as lit')
    .leftJoin('core.org_unit as ou', 'ou.id', 'lit.owner_unit_id')
    .select('lit.*', 'ou.name as owner_unit_name')
    .where('lit.id', id)
    .first();
  if (!row) throw notFound('Litigation');
  checkLegalAccess(ctx, row.owner_unit_id);
  const hearings = await db('legal.litigation_hearing').where({ litigation_id: id }).orderBy('hearing_date', 'asc');
  const costs = await db('legal.litigation_cost').where({ litigation_id: id }).orderBy('cost_date', 'asc');
  return { ...row, hearings, costs };
}

export async function createLitigation(db: Db, input: LitigationInput, userId: string): Promise<{ id: string }> {
  const id = newId();
  await db('legal.litigation').insert({
    id,
    case_ref: input.caseRef,
    description: input.description,
    plaintiff: input.plaintiff,
    defendant: input.defendant ?? 'County Government of Kisumu',
    claim_amount: input.claimAmount,
    next_hearing_date: input.nextHearingDate ?? null,
    status: input.status ?? 'active',
    owner_unit_id: input.ownerUnitId ?? null,
    notes: input.notes ?? null,
    created_by: userId,
    updated_by: userId,
  });
  return { id };
}

export async function addHearing(
  db: Db,
  litigationId: string,
  input: { hearingDate: string; outcome?: string | null; notes?: string | null },
  userId: string,
): Promise<{ id: string }> {
  const row = await db('legal.litigation').where({ id: litigationId }).first();
  if (!row) throw notFound('Litigation');

  const id = newId();
  await db('legal.litigation_hearing').insert({
    id,
    litigation_id: litigationId,
    hearing_date: input.hearingDate,
    outcome: input.outcome ?? null,
    notes: input.notes ?? null,
    created_by: userId,
  });

  // If no outcome yet (pending hearing), update next_hearing_date
  if (!input.outcome) {
    await db('legal.litigation').where({ id: litigationId }).update({
      next_hearing_date: input.hearingDate,
      updated_by: userId,
      row_version: db.raw('row_version + 1'),
    });
  }

  return { id };
}

export async function recordCost(
  db: Db,
  litigationId: string,
  input: { costDate?: string; amount: number; description: string; notes?: string | null },
  userId: string,
): Promise<{ id: string }> {
  const row = await db('legal.litigation').where({ id: litigationId }).first();
  if (!row) throw notFound('Litigation');

  const id = newId();
  await db('legal.litigation_cost').insert({
    id,
    litigation_id: litigationId,
    cost_date: input.costDate ?? new Date().toISOString().slice(0, 10),
    amount: input.amount,
    description: input.description,
    notes: input.notes ?? null,
    created_by: userId,
  });

  await db('legal.litigation').where({ id: litigationId }).update({
    legal_costs_to_date: db.raw(`legal_costs_to_date + ?`, [input.amount]),
    updated_by: userId,
    row_version: db.raw('row_version + 1'),
  });

  return { id };
}

export async function closeCase(
  db: Db,
  id: string,
  input: { status: string; notes?: string | null },
  userId: string,
): Promise<void> {
  const row = await db('legal.litigation').where({ id }).first();
  if (!row) throw notFound('Litigation');
  if (row.status !== 'active') throw invalidState('Only active litigation cases can be closed');

  const validStatuses = ['settled', 'dismissed', 'won', 'lost', 'withdrawn'];
  if (!validStatuses.includes(input.status)) {
    throw badRequest(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
  }

  await db('legal.litigation').where({ id }).update({
    status: input.status,
    ...(input.notes ? { notes: input.notes } : {}),
    updated_by: userId,
    row_version: db.raw('row_version + 1'),
  });
}

// ── Stock Losses ───────────────────────────────────────────────────────────

export async function listStockLosses(db: Db, ctx: Ctx): Promise<StockLossRow[]> {
  const q = db('legal.stock_loss as sl')
    .join('inventory.store as st', 'st.id', 'sl.store_id')
    .join('inventory.item_variant as v', 'v.id', 'sl.variant_id')
    .join('inventory.item as i', 'i.id', 'v.item_id')
    .leftJoin('core.org_unit as ou', 'ou.id', 'sl.owner_unit_id')
    .select('sl.*', 'st.name as store_name', 'i.name as item_name', 'v.name as variant_name', 'ou.name as owner_unit_name', 'i.unit_of_measure')
    .orderBy('sl.loss_date', 'desc');
  applyLegalScope(q, ctx, 'sl.owner_unit_id');
  return q;
}

export async function getStockLoss(db: Db, ctx: Ctx, id: string): Promise<StockLossDetail> {
  const row = await db('legal.stock_loss as sl')
    .join('inventory.store as st', 'st.id', 'sl.store_id')
    .join('inventory.item_variant as v', 'v.id', 'sl.variant_id')
    .join('inventory.item as i', 'i.id', 'v.item_id')
    .leftJoin('core.org_unit as ou', 'ou.id', 'sl.owner_unit_id')
    .select('sl.*', 'st.name as store_name', 'i.name as item_name', 'v.name as variant_name', 'ou.name as owner_unit_name', 'i.unit_of_measure')
    .where('sl.id', id)
    .first();
  if (!row) throw notFound('Stock loss');
  checkLegalAccess(ctx, row.owner_unit_id);
  return row;
}

export async function createStockLoss(db: Db, input: StockLossInput, userId: string): Promise<{ id: string }> {
  // Lookup current unit_cost from inventory.stock_balance
  const bal = await db('inventory.stock_balance')
    .where({ store_id: input.storeId, variant_id: input.variantId })
    .first();
  if (!bal) throw badRequest('No stock balance found for this store and variant combination');

  // Caller may supply an explicit unit cost (e.g. from an import sheet); fall back to stock balance cost.
  const unitCost = input.unitCost != null ? input.unitCost : Number(bal.unit_cost);
  const lossValue = Math.round(input.quantity * unitCost * 100) / 100;
  const serials = cleanSerials(input.serialNos);
  await checkStockSerials(db, input.variantId, input.storeId, input.quantity, serials);

  const id = newId();
  await db('legal.stock_loss').insert({
    id,
    store_id: input.storeId,
    variant_id: input.variantId,
    loss_date: input.lossDate ?? new Date().toISOString().slice(0, 10),
    loss_type: input.lossType,
    quantity: input.quantity,
    unit_cost: unitCost,
    loss_value: lossValue,
    police_ref: input.policeRef ?? null,
    owner_unit_id: input.ownerUnitId ?? null,
    notes: input.notes ?? null,
    serial_nos: serials,
    created_by: userId,
    updated_by: userId,
  });
  return { id };
}

export async function approveStockLoss(db: Db, id: string, userId: string): Promise<void> {
  await db.transaction(async (trx) => {
    const loss = await trx('legal.stock_loss').where({ id }).first();
    if (!loss) throw notFound('Stock loss');
    if (loss.state !== 'pending') throw invalidState('Only pending stock losses can be approved');
    if (loss.created_by === userId) throw forbidden('The approver cannot be the same person who raised the stock loss');

    const qty = Number(loss.quantity);
    const unitCost = Number(loss.unit_cost);

    // Check there is enough stock
    const bal = await trx('inventory.stock_balance')
      .where({ store_id: loss.store_id, variant_id: loss.variant_id })
      .first();
    if (!bal || Number(bal.quantity) < qty) {
      throw invalidState(`Insufficient stock: ${bal?.quantity ?? 0} available, ${qty} to write off`);
    }

    // Stock may have moved since the loss was recorded: the named units must still be enough.
    await checkStockSerials(trx, loss.variant_id, loss.store_id, qty, loss.serial_nos);
    await writeOffSerials(trx, { variantId: loss.variant_id, storeId: loss.store_id, stockLossId: id, lossDate: loss.loss_date, serials: loss.serial_nos });

    const newQty = Number(bal.quantity) - qty;
    const newValue = Math.round(newQty * unitCost * 100) / 100;

    // Update stock_balance
    await trx('inventory.stock_balance')
      .where({ store_id: loss.store_id, variant_id: loss.variant_id })
      .update({ quantity: newQty, updated_at: trx.fn.now() });

    // Write stock_ledger entry (WOF = write-off)
    await trx('inventory.stock_ledger').insert({
      id: newId(),
      variant_id: loss.variant_id,
      store_id: loss.store_id,
      movement_type: 'WOF',
      reference_id: id,
      reference_no: null,
      movement_date: loss.loss_date,
      qty_in: 0,
      qty_out: qty,
      unit_cost: unitCost,
      running_qty: newQty,
      running_value: newValue,
      created_by: userId,
    });

    // Update stock loss state
    await trx('legal.stock_loss').where({ id }).update({
      state: 'approved',
      updated_by: userId,
      row_version: trx.raw('row_version + 1'),
    });
  });
}

export async function rejectStockLoss(db: Db, id: string, userId: string): Promise<void> {
  const loss = await db('legal.stock_loss').where({ id }).first();
  if (!loss) throw notFound('Stock loss');
  if (loss.state !== 'pending') throw invalidState('Only pending stock losses can be rejected');

  await db('legal.stock_loss').where({ id }).update({
    state: 'rejected',
    updated_by: userId,
    row_version: db.raw('row_version + 1'),
  });
}
