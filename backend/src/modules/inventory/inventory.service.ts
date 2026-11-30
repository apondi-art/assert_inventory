import type { Db, Trx } from '../../platform/db.js';
import type { Ctx } from '../../platform/context.js';
import { badRequest, notFound, conflict, invalidState, sodViolation } from '../../platform/errors.js';
import { newId } from '../../utils/conventions.js';
import { nextNumber } from '../core/core.service.js';
import { ASSET_CLASSES, createDraftRegistration } from '../assets/assets.service.js';
import {
  captureSerials, checkFoundSerials, checkReceiptSerials, checkStockSerials, cleanSerials, foundSerials, issueSerials, missingSerials, moveSerials, receiveSerials,
} from './serials.js';

// ── Types ──────────────────────────────────────────────────────────────────

export interface CategoryInput {
  code: string;
  name: string;
  description?: string | null;
}

export interface ItemInput {
  code: string;
  name: string;
  categoryId: string;
  unitOfMeasure: string;
  description?: string | null;
}

export interface VariantInput {
  code: string;
  name: string;
  itemId: string;
  make?: string | null;
  model?: string | null;
  specification?: string | null;
  reorderLevel?: number;
  capitalisationFlag?: boolean;
  capitalisationThreshold?: number | null;
  assetClassCode?: string | null;
  /** Each unit may have a serial number, recorded on receipt and named whenever the unit leaves a store. */
  serialTracked?: boolean;
}

export interface StoreInput {
  code: string;
  name: string;
  storeType: 'main' | 'departmental';
  departmentId?: string | null;
  location?: string | null;
  keeperId?: string | null;
}

// ── Categories ─────────────────────────────────────────────────────────────

export async function listCategories(db: Db) {
  return db('inventory.item_category').where({ active: true }).orderBy('name');
}

export async function createCategory(db: Db, input: CategoryInput, userId: string) {
  const existing = await db('inventory.item_category').where({ code: input.code }).first('id');
  if (existing) throw conflict(`Category code "${input.code}" already exists`);
  const [row] = await db('inventory.item_category')
    .insert({ id: newId(), code: input.code.toUpperCase(), name: input.name, description: input.description ?? null, created_by: userId, updated_by: userId })
    .returning('*');
  return row;
}

// ── Items ──────────────────────────────────────────────────────────────────

export async function listItems(db: Db, categoryId?: string) {
  const q = db('inventory.item as i')
    .join('inventory.item_category as c', 'c.id', 'i.category_id')
    .select('i.*', 'c.name as category_name')
    .where('i.active', true)
    .orderBy('i.name');
  if (categoryId) q.where('i.category_id', categoryId);
  return q;
}

export async function getItem(db: Db, id: string) {
  const item = await db('inventory.item as i')
    .join('inventory.item_category as c', 'c.id', 'i.category_id')
    .select('i.*', 'c.name as category_name')
    .where('i.id', id)
    .first();
  if (!item) throw notFound('Item');

  const variants = await db('inventory.item_variant').where({ item_id: id, active: true }).orderBy('name');
  return { ...item, variants };
}

export async function createItem(db: Db, input: ItemInput, userId: string) {
  const existing = await db('inventory.item').where({ code: input.code }).first('id');
  if (existing) throw conflict(`Item code "${input.code}" already exists`);

  const category = await db('inventory.item_category').where({ id: input.categoryId, active: true }).first('id');
  if (!category) throw notFound('Category');

  const [row] = await db('inventory.item')
    .insert({ id: newId(), code: input.code.toUpperCase(), name: input.name, category_id: input.categoryId, unit_of_measure: input.unitOfMeasure, description: input.description ?? null, created_by: userId, updated_by: userId })
    .returning('*');
  return row;
}

// ── Variants ───────────────────────────────────────────────────────────────

export async function createVariant(db: Db, input: VariantInput, userId: string) {
  const existing = await db('inventory.item_variant').where({ code: input.code }).first('id');
  if (existing) throw conflict(`Variant code "${input.code}" already exists`);

  const item = await db('inventory.item').where({ id: input.itemId, active: true }).first('id');
  if (!item) throw notFound('Item');

  if (input.capitalisationFlag && !input.capitalisationThreshold) {
    throw conflict('Capitalisation threshold is required when capitalisation flag is set');
  }
  if (input.assetClassCode && !(ASSET_CLASSES as readonly string[]).includes(input.assetClassCode)) {
    throw conflict(`Unknown asset class: ${input.assetClassCode}`);
  }

  const [row] = await db('inventory.item_variant')
    .insert({
      id: newId(),
      item_id: input.itemId,
      code: input.code.toUpperCase(),
      name: input.name,
      make: input.make ?? null,
      model: input.model ?? null,
      specification: input.specification ?? null,
      reorder_level: input.reorderLevel ?? 0,
      capitalisation_flag: input.capitalisationFlag ?? false,
      capitalisation_threshold: input.capitalisationThreshold ?? null,
      asset_class_code: input.assetClassCode ?? null,
      serial_tracked: input.serialTracked ?? false,
      created_by: userId,
      updated_by: userId,
    })
    .returning('*');
  return row;
}

export async function listVariants(db: Db, itemId: string) {
  const item = await db('inventory.item').where({ id: itemId }).first('id');
  if (!item) throw notFound('Item');
  return db('inventory.item_variant').where({ item_id: itemId, active: true }).orderBy('name');
}

// ── Stores ─────────────────────────────────────────────────────────────────

export async function listStores(db: Db) {
  return db('inventory.store as s')
    .leftJoin('core.org_unit as d', 'd.id', 's.department_id')
    .select('s.*', 'd.name as department_name')
    .where('s.active', true)
    .orderBy('s.name');
}

export async function createStore(db: Db, input: StoreInput, userId: string) {
  const existing = await db('inventory.store').where({ code: input.code }).first('id');
  if (existing) throw conflict(`Store code "${input.code}" already exists`);

  const [row] = await db('inventory.store')
    .insert({
      id: newId(),
      code: input.code.toUpperCase(),
      name: input.name,
      store_type: input.storeType,
      department_id: input.departmentId ?? null,
      location: input.location ?? null,
      keeper_id: input.keeperId ?? null,
      created_by: userId,
      updated_by: userId,
    })
    .returning('*');
  return row;
}

// ── Stock balances ──────────────────────────────────────────────────────────

export async function getStockBalance(db: Db, variantId: string, storeId: string) {
  return db('inventory.stock_balance').where({ variant_id: variantId, store_id: storeId }).first();
}

export async function listStockBalances(db: Db, storeId: string) {
  return db('inventory.stock_balance as sb')
    .join('inventory.item_variant as v', 'v.id', 'sb.variant_id')
    .join('inventory.item as i', 'i.id', 'v.item_id')
    .join('inventory.item_category as c', 'c.id', 'i.category_id')
    .select(
      'sb.*',
      'v.code as variant_code',
      'v.name as variant_name',
      'i.code as item_code',
      'i.name as item_name',
      'i.unit_of_measure',
      'c.name as category_name',
    )
    .where('sb.store_id', storeId)
    .orderBy('i.name');
}

// ── GRN ────────────────────────────────────────────────────────────────────

export interface GrnInput {
  storeId: string;
  supplierName: string;
  lpoRef?: string | null;
  deliveryNote?: string | null;
  invoiceRef?: string | null;
  receivedOn?: string;
  notes?: string | null;
}

export interface GrnLineInput {
  variantId: string;
  quantity: number;
  unitCost: number;
  notes?: string | null;
  /** For serial-tracked variants: optional, at most one per unit. */
  serialNos?: string[];
}

export async function listGrns(db: Db, storeId?: string) {
  const q = db('inventory.grn as g')
    .join('inventory.store as s', 's.id', 'g.store_id')
    .select('g.*', 's.name as store_name', 's.code as store_code')
    .orderBy('g.created_at', 'desc');
  if (storeId) q.where('g.store_id', storeId);
  return q;
}

export async function getGrn(db: Db, id: string) {
  const grn = await db('inventory.grn as g')
    .join('inventory.store as s', 's.id', 'g.store_id')
    .select('g.*', 's.name as store_name', 's.code as store_code')
    .where('g.id', id)
    .first();
  if (!grn) throw notFound('GRN');

  const lines = await db('inventory.grn_line as l')
    .join('inventory.item_variant as v', 'v.id', 'l.variant_id')
    .join('inventory.item as i', 'i.id', 'v.item_id')
    .select(
      'l.*',
      'v.code as variant_code',
      'v.name as variant_name',
      'v.capitalisation_flag',
      'v.capitalisation_threshold',
      'v.asset_class_code',
      'v.serial_tracked',
      'i.name as item_name',
      'i.unit_of_measure',
    )
    .where('l.grn_id', id)
    .orderBy('i.name');

  return { ...grn, lines };
}

export async function createGrn(db: Db, input: GrnInput, userId: string) {
  const store = await db('inventory.store').where({ id: input.storeId, active: true }).first('id');
  if (!store) throw notFound('Store');

  const [row] = await db('inventory.grn')
    .insert({
      id: newId(),
      store_id: input.storeId,
      supplier_name: input.supplierName,
      lpo_ref: input.lpoRef ?? null,
      delivery_note: input.deliveryNote ?? null,
      invoice_ref: input.invoiceRef ?? null,
      received_on: input.receivedOn ?? new Date().toISOString().slice(0, 10),
      notes: input.notes ?? null,
      state: 'draft',
      created_by: userId,
      updated_by: userId,
    })
    .returning('*');
  return row;
}

export async function addGrnLine(db: Db, grnId: string, input: GrnLineInput) {
  const grn = await db('inventory.grn').where({ id: grnId }).first();
  if (!grn) throw notFound('GRN');
  if (!['draft', 'returned'].includes(grn.state)) throw invalidState('GRN is not in draft state');

  const variant = await db('inventory.item_variant').where({ id: input.variantId, active: true }).first('id');
  if (!variant) throw notFound('Variant');

  const existing = await db('inventory.grn_line').where({ grn_id: grnId, variant_id: input.variantId }).first('id');
  if (existing) throw conflict('This variant is already on this GRN — edit the existing line');

  const serials = cleanSerials(input.serialNos);
  await checkReceiptSerials(db, input.variantId, input.quantity, serials);

  const [row] = await db('inventory.grn_line')
    .insert({
      id: newId(),
      grn_id: grnId,
      variant_id: input.variantId,
      quantity: input.quantity,
      unit_cost: input.unitCost,
      notes: input.notes ?? null,
      serial_nos: serials,
    })
    .returning('*');
  return row;
}

export async function updateGrnLine(db: Db, lineId: string, input: Partial<GrnLineInput>) {
  const line = await db('inventory.grn_line as l')
    .join('inventory.grn as g', 'g.id', 'l.grn_id')
    .where('l.id', lineId)
    .select('l.grn_id', 'l.variant_id', 'l.quantity', 'l.serial_nos', 'g.state')
    .first();
  if (!line) throw notFound('GRN line');
  if (!['draft', 'returned'].includes(line.state)) throw invalidState('GRN is not in draft state');

  const serials = input.serialNos !== undefined ? cleanSerials(input.serialNos) : (line.serial_nos as string[]);
  await checkReceiptSerials(db, line.variant_id, input.quantity ?? Number(line.quantity), serials);

  const [row] = await db('inventory.grn_line')
    .where({ id: lineId })
    .update({
      ...(input.quantity !== undefined && { quantity: input.quantity }),
      ...(input.unitCost !== undefined && { unit_cost: input.unitCost }),
      ...(input.notes !== undefined && { notes: input.notes }),
      ...(input.serialNos !== undefined && { serial_nos: serials }),
    })
    .returning('*');
  return row;
}

export async function removeGrnLine(db: Db, lineId: string) {
  const line = await db('inventory.grn_line as l')
    .join('inventory.grn as g', 'g.id', 'l.grn_id')
    .where('l.id', lineId)
    .select('l.grn_id', 'g.state')
    .first();
  if (!line) throw notFound('GRN line');
  if (!['draft', 'returned'].includes(line.state)) throw invalidState('GRN is not in draft state');

  await db('inventory.grn_line').where({ id: lineId }).delete();
}

/**
 * Post a GRN: called by the workflow engine after DACO approval.
 * 1. Assign doc_no (gap-free, scoped by DEPT + FY)
 * 2. Update stock_balance using Moving Average Cost (MAC)
 * 3. Insert stock_ledger rows (append-only audit trail)
 * 4. Auto-create draft asset registrations for capitalised variants
 */
export async function postGrn(trx: Trx, grnId: string, ctx: Ctx): Promise<void> {
  const grn = await trx('inventory.grn').where({ id: grnId }).first();
  if (!grn) throw notFound('GRN');

  const lines = await trx('inventory.grn_line as l')
    .join('inventory.item_variant as v', 'v.id', 'l.variant_id')
    .select('l.*', 'v.capitalisation_flag', 'v.capitalisation_threshold', 'v.asset_class_code', 'v.name as variant_name')
    .where('l.grn_id', grnId);

  if (lines.length === 0) throw invalidState('GRN has no lines — add items before submitting');
  for (const line of lines) await checkReceiptSerials(trx, line.variant_id, Number(line.quantity), line.serial_nos);

  // determine number series scope: store dept code + financial year
  const store = await trx('inventory.store').where({ id: grn.store_id }).first();
  const deptCode = store?.department_id
    ? ((await trx('core.org_unit').where({ id: store.department_id }).first('code'))?.code ?? 'COUNTY')
    : 'COUNTY';
  const fy = await trx('core.financial_year')
    .where('starts_on', '<=', grn.received_on)
    .andWhere('ends_on', '>=', grn.received_on)
    .first('code');
  const fyCode = fy?.code ?? new Date(grn.received_on).getFullYear().toString();

  const docNo = await nextNumber(trx, 'GRN', { DEPT: deptCode, FY: fyCode });

  for (const line of lines) {
    // current balance for this variant in this store
    const bal = await trx('inventory.stock_balance')
      .where({ variant_id: line.variant_id, store_id: grn.store_id })
      .first();

    // Moving Average Cost: (old_qty * old_cost + new_qty * new_cost) / (old_qty + new_qty)
    const oldQty = bal ? Number(bal.quantity) : 0;
    const oldCost = bal ? Number(bal.unit_cost) : 0;
    const newQty = Number(line.quantity);
    const newCost = Number(line.unit_cost);
    const totalQty = oldQty + newQty;
    const newMac = totalQty > 0 ? (oldQty * oldCost + newQty * newCost) / totalQty : newCost;
    const newValue = Math.round(totalQty * newMac * 100) / 100;

    if (bal) {
      await trx('inventory.stock_balance')
        .where({ variant_id: line.variant_id, store_id: grn.store_id })
        .update({ quantity: totalQty, unit_cost: newMac, updated_at: trx.fn.now() });
    } else {
      await trx('inventory.stock_balance').insert({
        id: newId(),
        variant_id: line.variant_id,
        store_id: grn.store_id,
        quantity: totalQty,
        unit_cost: newMac,
      });
    }

    // append-only stock ledger entry
    await trx('inventory.stock_ledger').insert({
      id: newId(),
      variant_id: line.variant_id,
      store_id: grn.store_id,
      movement_type: 'GRN',
      reference_id: grnId,
      reference_no: docNo,
      movement_date: grn.received_on,
      qty_in: newQty,
      qty_out: 0,
      unit_cost: newCost,
      running_qty: totalQty,
      running_value: newValue,
      created_by: ctx.user.id,
    });

    const unitIds = await receiveSerials(trx, { variantId: line.variant_id, storeId: grn.store_id, grnLineId: line.id, receivedOn: grn.received_on, serials: line.serial_nos });

    // auto-capitalise: compare the GRN line unit_cost (what was actually paid),
    // not newCost (MAC), against the threshold — MAC is a blended average and
    // must not drive the capitalisation decision or the asset acquisition cost.
    const lineUnitCost = Number(line.unit_cost);
    if (line.capitalisation_flag && line.capitalisation_threshold
        && lineUnitCost >= Number(line.capitalisation_threshold)
        && line.asset_class_code) {
      const ownerUnitId = store?.department_id
        ?? (await trx('core.org_unit').whereNull('parent_id').first('id'))?.id;
      if (!ownerUnitId) throw new Error(`Cannot capitalise GRN line ${line.id}: no owner unit found`);
      const unitQty = Math.round(Number(line.quantity));
      for (let i = 0; i < unitQty; i++) {
        const assetReg = await createDraftRegistration(trx, ctx, {
          classCode: line.asset_class_code,
          description: line.variant_name,
          cost: String(line.unit_cost), // numeric string from pg; no float round-trip
          ownerUnitId,
          acquisitionDate: grn.received_on,
          serialNo: line.serial_nos[i] ?? null,
          source: { module: 'inventory', doc: 'GRN', grn_id: grnId, grn_line_id: line.id, unit_index: i + 1, of: unitQty },
        });
        if (unitIds[i] && assetReg?.id) await trx('inventory.serial_unit').where({ id: unitIds[i] }).update({ asset_reg_id: assetReg.id });
        // Link the first registration back to the GRN line for quick navigation
        if (i === 0 && assetReg?.id) {
          await trx('inventory.grn_line').where({ id: line.id }).update({ asset_reg_id: assetReg.id });
        }
      }
    }
  }

  await trx('inventory.grn')
    .where({ id: grnId })
    .update({ doc_no: docNo, state: 'posted', updated_at: trx.fn.now(), updated_by: ctx.user.id });
}

// ── Requisitions ────────────────────────────────────────────────────────────

export interface RequisitionInput {
  storeId: string;
  requestingDeptId?: string | null;
  purpose?: string | null;
  requiredBy?: string | null;
  notes?: string | null;
}

export interface RequisitionLineInput {
  variantId: string;
  qtyRequested: number;
  notes?: string | null;
}

export async function listRequisitions(db: Db, storeId?: string, deptId?: string) {
  const q = db('inventory.requisition as r')
    .join('inventory.store as s', 's.id', 'r.store_id')
    .leftJoin('core.org_unit as d', 'd.id', 'r.requesting_dept_id')
    .select('r.*', 's.name as store_name', 's.code as store_code', 'd.name as dept_name')
    .orderBy('r.created_at', 'desc');
  if (storeId) q.where('r.store_id', storeId);
  if (deptId) q.where('r.requesting_dept_id', deptId);
  return q;
}

export async function getRequisition(db: Db, id: string) {
  const req = await db('inventory.requisition as r')
    .join('inventory.store as s', 's.id', 'r.store_id')
    .leftJoin('core.org_unit as d', 'd.id', 'r.requesting_dept_id')
    .select('r.*', 's.name as store_name', 's.code as store_code', 'd.name as dept_name')
    .where('r.id', id)
    .first();
  if (!req) throw notFound('Requisition');

  const lines = await db('inventory.requisition_line as l')
    .join('inventory.item_variant as v', 'v.id', 'l.variant_id')
    .join('inventory.item as i', 'i.id', 'v.item_id')
    .select(
      'l.*',
      'v.code as variant_code',
      'v.name as variant_name',
      'v.serial_tracked',
      'i.name as item_name',
      'i.unit_of_measure',
      db.raw('(l.qty_requested - l.qty_issued) as qty_balance'),
    )
    .where('l.requisition_id', id)
    .orderBy('i.name');

  const issues = await db('inventory.issue').where({ requisition_id: id }).orderBy('issued_on');

  return { ...req, lines, issues };
}

export async function createRequisition(db: Db, input: RequisitionInput, userId: string) {
  const store = await db('inventory.store').where({ id: input.storeId, active: true }).first('id');
  if (!store) throw notFound('Store');

  const [row] = await db('inventory.requisition')
    .insert({
      id: newId(),
      store_id: input.storeId,
      requesting_dept_id: input.requestingDeptId ?? null,
      purpose: input.purpose ?? null,
      required_by: input.requiredBy ?? null,
      notes: input.notes ?? null,
      state: 'draft',
      created_by: userId,
      updated_by: userId,
    })
    .returning('*');
  return row;
}

export async function addRequisitionLine(db: Db, reqId: string, input: RequisitionLineInput) {
  const req = await db('inventory.requisition').where({ id: reqId }).first();
  if (!req) throw notFound('Requisition');
  if (!['draft', 'returned'].includes(req.state)) throw invalidState('Requisition is not in draft state');

  const variant = await db('inventory.item_variant').where({ id: input.variantId, active: true }).first('id');
  if (!variant) throw notFound('Variant');

  const existing = await db('inventory.requisition_line').where({ requisition_id: reqId, variant_id: input.variantId }).first('id');
  if (existing) throw conflict('This variant is already on this requisition');

  const [row] = await db('inventory.requisition_line')
    .insert({
      id: newId(),
      requisition_id: reqId,
      variant_id: input.variantId,
      qty_requested: input.qtyRequested,
      notes: input.notes ?? null,
    })
    .returning('*');
  return row;
}

export async function removeRequisitionLine(db: Db, lineId: string) {
  const line = await db('inventory.requisition_line as l')
    .join('inventory.requisition as r', 'r.id', 'l.requisition_id')
    .where('l.id', lineId)
    .select('l.requisition_id', 'r.state')
    .first();
  if (!line) throw notFound('Requisition line');
  if (!['draft', 'returned'].includes(line.state)) throw invalidState('Requisition is not in draft state');
  await db('inventory.requisition_line').where({ id: lineId }).delete();
}

/** Called by workflow engine when REQ is approved. Opens the REQ for issuing. */
export async function postRequisition(trx: Trx, reqId: string, ctx: Ctx): Promise<void> {
  const req = await trx('inventory.requisition').where({ id: reqId }).first();
  if (!req) throw notFound('Requisition');

  const lines = await trx('inventory.requisition_line').where({ requisition_id: reqId });
  if (lines.length === 0) throw invalidState('Requisition has no lines');

  // assign doc number
  const deptCode = req.requesting_dept_id
    ? ((await trx('core.org_unit').where({ id: req.requesting_dept_id }).first('code'))?.code ?? 'COUNTY')
    : 'COUNTY';
  const fy = await trx('core.financial_year')
    .where('starts_on', '<=', trx.fn.now())
    .andWhere('ends_on', '>=', trx.fn.now())
    .first('code');
  const fyCode = fy?.code ?? new Date().getFullYear().toString();

  const docNo = await nextNumber(trx, 'REQ', { DEPT: deptCode, FY: fyCode });

  await trx('inventory.requisition')
    .where({ id: reqId })
    .update({ doc_no: docNo, state: 'open', updated_at: trx.fn.now(), updated_by: ctx.user.id });
}

// ── Issue notes ─────────────────────────────────────────────────────────────

export interface IssueLineInput {
  requisitionLineId: string;
  variantId: string;
  qtyIssued: number;
  /** For serial-tracked variants: the recorded units handed over (see checkStockSerials). */
  serialNos?: string[];
  /** Serials of units handed over that had none on record (#57). */
  capturedSerialNos?: string[];
}

export async function getIssue(db: Db, issueId: string) {
  const issue = await db('inventory.issue as iss')
    .join('inventory.requisition as r', 'r.id', 'iss.requisition_id')
    .join('inventory.store as s', 's.id', 'iss.store_id')
    .select('iss.*', 'r.doc_no as req_doc_no', 's.name as store_name')
    .where('iss.id', issueId)
    .first();
  if (!issue) throw notFound('Issue note');

  const lines = await db('inventory.issue_line as il')
    .join('inventory.requisition_line as rl', 'rl.id', 'il.requisition_line_id')
    .join('inventory.item_variant as v', 'v.id', 'il.variant_id')
    .join('inventory.item as i', 'i.id', 'v.item_id')
    .select('il.*', 'v.name as variant_name', 'v.code as variant_code', 'v.serial_tracked', 'i.name as item_name', 'i.unit_of_measure', 'rl.qty_requested', 'rl.qty_issued as req_qty_issued')
    .where('il.issue_id', issueId);

  return { ...issue, lines };
}

export async function createIssue(db: Db, reqId: string, lines: IssueLineInput[], userId: string) {
  const req = await db('inventory.requisition').where({ id: reqId }).first();
  if (!req) throw notFound('Requisition');
  if (!['open', 'partial'].includes(req.state)) throw invalidState('Requisition must be open or partially fulfilled to issue stock');

  if (lines.length === 0) throw invalidState('Issue must have at least one line');

  // validate each line: qty must not exceed outstanding balance and available stock
  for (const l of lines) {
    const reqLine = await db('inventory.requisition_line').where({ id: l.requisitionLineId }).first();
    if (!reqLine) throw notFound(`Requisition line ${l.requisitionLineId}`);

    const balance = Number(reqLine.qty_requested) - Number(reqLine.qty_issued);
    if (l.qtyIssued > balance) {
      throw conflict(`Cannot issue ${l.qtyIssued} — only ${balance} still outstanding on this line`);
    }

    const stock = await db('inventory.stock_balance')
      .where({ variant_id: l.variantId, store_id: req.store_id })
      .first();
    const available = stock ? Number(stock.quantity) : 0;
    if (l.qtyIssued > available) {
      throw conflict(`Insufficient stock: ${available} available, ${l.qtyIssued} requested`);
    }
    if (reqLine.variant_id !== l.variantId) throw conflict('The variant does not match the requisition line');
    // One list for repeats, so a serial can't be both chosen and typed.
    cleanSerials([...(l.serialNos ?? []), ...(l.capturedSerialNos ?? [])]);
    l.serialNos = cleanSerials(l.serialNos);
    l.capturedSerialNos = cleanSerials(l.capturedSerialNos);
    await checkStockSerials(db, l.variantId, req.store_id, l.qtyIssued, l.serialNos, { captured: l.capturedSerialNos });
  }

  // create the issue in a transaction
  return db.transaction(async (trx) => {
    const [issue] = await trx('inventory.issue')
      .insert({
        id: newId(),
        requisition_id: reqId,
        store_id: req.store_id,
        issued_on: new Date().toISOString().slice(0, 10),
        state: 'draft',
        created_by: userId,
        updated_by: userId,
      })
      .returning('*');

    for (const l of lines) {
      await trx('inventory.issue_line').insert({
        id: newId(),
        issue_id: issue.id,
        requisition_line_id: l.requisitionLineId,
        variant_id: l.variantId,
        qty_issued: l.qtyIssued,
        unit_cost: 0, // filled in on posting
        serial_nos: l.serialNos ?? [],
        captured_serial_nos: l.capturedSerialNos ?? [],
      });
    }

    return issue;
  });
}

/** Post an issue note: reduce stock, write ledger, update REQ fulfilment. */
export async function postIssue(trx: Trx, issueId: string, ctx: Ctx): Promise<void> {
  const issue = await trx('inventory.issue').where({ id: issueId }).first();
  if (!issue) throw notFound('Issue note');
  if (issue.state === 'posted') throw invalidState('Already posted');

  const req = await trx('inventory.requisition').where({ id: issue.requisition_id }).first();
  if (!req) throw notFound('Requisition');

  const lines = await trx('inventory.issue_line').where({ issue_id: issueId });

  // determine number scope
  const deptCode = req.requesting_dept_id
    ? ((await trx('core.org_unit').where({ id: req.requesting_dept_id }).first('code'))?.code ?? 'COUNTY')
    : 'COUNTY';
  const fy = await trx('core.financial_year')
    .where('starts_on', '<=', issue.issued_on)
    .andWhere('ends_on', '>=', issue.issued_on)
    .first('code');
  const fyCode = fy?.code ?? new Date(issue.issued_on).getFullYear().toString();
  const docNo = await nextNumber(trx, 'ISS', { DEPT: deptCode, FY: fyCode });

  for (const line of lines) {
    const bal = await trx('inventory.stock_balance')
      .where({ variant_id: line.variant_id, store_id: issue.store_id })
      .first();

    const currentQty = bal ? Number(bal.quantity) : 0;
    const currentCost = bal ? Number(bal.unit_cost) : 0;
    const qtyIssued = Number(line.qty_issued);
    const newQty = currentQty - qtyIssued;

    if (newQty < 0) throw invalidState(`Insufficient stock for variant ${line.variant_id}: ${currentQty} available, ${qtyIssued} to issue`);
    // Stock may have moved since the issue was drafted: the named units must still be enough.
    await checkStockSerials(trx, line.variant_id, issue.store_id, qtyIssued, line.serial_nos, { captured: line.captured_serial_nos });

    // update stock balance (cost stays the same — MAC doesn't change on outflows)
    await trx('inventory.stock_balance')
      .where({ variant_id: line.variant_id, store_id: issue.store_id })
      .update({ quantity: newQty, updated_at: trx.fn.now() });

    // stock ledger entry
    await trx('inventory.stock_ledger').insert({
      id: newId(),
      variant_id: line.variant_id,
      store_id: issue.store_id,
      movement_type: 'ISS',
      reference_id: issueId,
      reference_no: docNo,
      movement_date: issue.issued_on,
      qty_in: 0,
      qty_out: qtyIssued,
      unit_cost: currentCost,
      running_qty: newQty,
      running_value: Math.round(newQty * currentCost * 100) / 100,
      created_by: ctx.user.id,
    });

    // update issue_line with the MAC cost used
    await trx('inventory.issue_line').where({ id: line.id }).update({ unit_cost: currentCost });
    await issueSerials(trx, { variantId: line.variant_id, storeId: issue.store_id, issueLineId: line.id, issuedOn: issue.issued_on, serials: line.serial_nos });
    await captureSerials(trx, { variantId: line.variant_id, fromStoreId: issue.store_id, issueLineId: line.id, issuedOn: issue.issued_on, serials: line.captured_serial_nos });

    // update requisition_line.qty_issued
    await trx('inventory.requisition_line')
      .where({ id: line.requisition_line_id })
      .increment('qty_issued', qtyIssued);
  }

  // update issue doc_no and state
  await trx('inventory.issue')
    .where({ id: issueId })
    .update({ doc_no: docNo, state: 'posted', updated_at: trx.fn.now(), updated_by: ctx.user.id });

  // recalculate requisition state: open | partial | fulfilled
  const reqLines = await trx('inventory.requisition_line').where({ requisition_id: req.id });
  const allFulfilled = reqLines.every((l: any) => Number(l.qty_issued) >= Number(l.qty_requested));
  const anyIssued = reqLines.some((l: any) => Number(l.qty_issued) > 0);
  const newReqState = allFulfilled ? 'fulfilled' : anyIssued ? 'partial' : 'open';

  await trx('inventory.requisition')
    .where({ id: req.id })
    .update({ state: newReqState, updated_at: trx.fn.now(), updated_by: ctx.user.id });
}

// ── Store Transfers ─────────────────────────────────────────────────────────

export interface StoreTransferInput {
  fromStoreId: string;
  toStoreId: string;
  transferDate?: string;
  reason?: string | null;
  notes?: string | null;
}

export interface StoreTransferLineInput {
  variantId: string;
  quantity: number;
  /** For serial-tracked variants: the recorded units that move (see checkStockSerials). */
  serialNos?: string[];
  /** Serials of units that move with none on record (#57); they arrive recorded. */
  capturedSerialNos?: string[];
}

export async function listStoreTransfers(db: Db, storeId?: string) {
  const q = db('inventory.store_transfer as t')
    .join('inventory.store as sf', 'sf.id', 't.from_store_id')
    .join('inventory.store as st', 'st.id', 't.to_store_id')
    .select('t.*', 'sf.name as from_store_name', 'sf.code as from_store_code', 'st.name as to_store_name', 'st.code as to_store_code')
    .orderBy('t.created_at', 'desc');
  if (storeId) q.where((b) => b.where('t.from_store_id', storeId).orWhere('t.to_store_id', storeId));
  return q;
}

export async function getStoreTransfer(db: Db, id: string) {
  const transfer = await db('inventory.store_transfer as t')
    .join('inventory.store as sf', 'sf.id', 't.from_store_id')
    .join('inventory.store as st', 'st.id', 't.to_store_id')
    .select('t.*', 'sf.name as from_store_name', 'st.name as to_store_name')
    .where('t.id', id)
    .first();
  if (!transfer) throw notFound('Store transfer');

  const lines = await db('inventory.store_transfer_line as l')
    .join('inventory.item_variant as v', 'v.id', 'l.variant_id')
    .join('inventory.item as i', 'i.id', 'v.item_id')
    .select('l.*', 'v.code as variant_code', 'v.name as variant_name', 'v.serial_tracked', 'i.name as item_name', 'i.unit_of_measure')
    .where('l.transfer_id', id)
    .orderBy('i.name');

  return { ...transfer, lines };
}

export async function createStoreTransfer(db: Db, input: StoreTransferInput, userId: string) {
  if (input.fromStoreId === input.toStoreId) throw conflict('From and to stores must be different');
  const [from, to] = await Promise.all([
    db('inventory.store').where({ id: input.fromStoreId, active: true }).first('id'),
    db('inventory.store').where({ id: input.toStoreId, active: true }).first('id'),
  ]);
  if (!from) throw notFound('From store');
  if (!to) throw notFound('To store');

  const [row] = await db('inventory.store_transfer')
    .insert({
      id: newId(),
      from_store_id: input.fromStoreId,
      to_store_id: input.toStoreId,
      transfer_date: input.transferDate ?? new Date().toISOString().slice(0, 10),
      reason: input.reason ?? null,
      notes: input.notes ?? null,
      state: 'draft',
      created_by: userId,
      updated_by: userId,
    })
    .returning('*');
  return row;
}

export async function addStoreTransferLine(db: Db, transferId: string, input: StoreTransferLineInput) {
  const transfer = await db('inventory.store_transfer').where({ id: transferId }).first();
  if (!transfer) throw notFound('Store transfer');
  if (transfer.state !== 'draft') throw invalidState('Transfer is not in draft state');

  const variant = await db('inventory.item_variant').where({ id: input.variantId, active: true }).first('id');
  if (!variant) throw notFound('Variant');

  const existing = await db('inventory.store_transfer_line').where({ transfer_id: transferId, variant_id: input.variantId }).first('id');
  if (existing) throw conflict('This variant is already on this transfer');

  cleanSerials([...(input.serialNos ?? []), ...(input.capturedSerialNos ?? [])]);
  const serials = cleanSerials(input.serialNos);
  const captured = cleanSerials(input.capturedSerialNos);
  await checkStockSerials(db, input.variantId, transfer.from_store_id, input.quantity, serials, { captured });

  const [row] = await db('inventory.store_transfer_line')
    .insert({ id: newId(), transfer_id: transferId, variant_id: input.variantId, quantity: input.quantity, serial_nos: serials, captured_serial_nos: captured })
    .returning('*');
  return row;
}

export async function removeStoreTransferLine(db: Db, lineId: string) {
  const line = await db('inventory.store_transfer_line as l')
    .join('inventory.store_transfer as t', 't.id', 'l.transfer_id')
    .where('l.id', lineId).select('t.state').first();
  if (!line) throw notFound('Transfer line');
  if (line.state !== 'draft') throw invalidState('Transfer is not in draft state');
  await db('inventory.store_transfer_line').where({ id: lineId }).delete();
}

export async function postStoreTransfer(trx: Trx, transferId: string, ctx: Ctx): Promise<void> {
  const transfer = await trx('inventory.store_transfer').where({ id: transferId }).first();
  if (!transfer) throw notFound('Store transfer');
  if (transfer.state !== 'draft') throw invalidState('Transfer is not in draft state');
  // Segregation of duties: whoever raised the transfer cannot also post it.
  // created_by is nullable at the column level, so fail closed when it is
  // missing: without a known raiser the check cannot be satisfied.
  if (!transfer.created_by) throw sodViolation('This transfer has no recorded creator, so it cannot be posted');
  if (transfer.created_by === ctx.user.id) throw sodViolation('You raised this transfer, so another storekeeper must post it');

  const lines = await trx('inventory.store_transfer_line').where({ transfer_id: transferId });
  if (lines.length === 0) throw invalidState('Transfer has no lines');

  // validate stock available in FROM store
  for (const line of lines) {
    const bal = await trx('inventory.stock_balance').where({ variant_id: line.variant_id, store_id: transfer.from_store_id }).first();
    if (!bal || Number(bal.quantity) < Number(line.quantity)) {
      throw conflict(`Insufficient stock in source store for variant ${line.variant_id}: ${bal?.quantity ?? 0} available, ${line.quantity} to transfer`);
    }
    await checkStockSerials(trx, line.variant_id, transfer.from_store_id, Number(line.quantity), line.serial_nos, { captured: line.captured_serial_nos });
  }

  const fromStore = await trx('inventory.store').where({ id: transfer.from_store_id }).first();
  const deptCode = fromStore?.department_id
    ? ((await trx('core.org_unit').where({ id: fromStore.department_id }).first('code'))?.code ?? 'COUNTY')
    : 'COUNTY';
  const fy = await trx('core.financial_year')
    .where('starts_on', '<=', transfer.transfer_date)
    .andWhere('ends_on', '>=', transfer.transfer_date)
    .first('code');
  const fyCode = fy?.code ?? new Date(transfer.transfer_date).getFullYear().toString();
  const docNo = await nextNumber(trx, 'STO', { DEPT: deptCode, FY: fyCode });

  for (const line of lines) {
    const fromBal = await trx('inventory.stock_balance').where({ variant_id: line.variant_id, store_id: transfer.from_store_id }).first();
    const mac = fromBal ? Number(fromBal.unit_cost) : 0;
    const qty = Number(line.quantity);
    const newFromQty = Number(fromBal!.quantity) - qty;

    // reduce FROM store
    await trx('inventory.stock_balance')
      .where({ variant_id: line.variant_id, store_id: transfer.from_store_id })
      .update({ quantity: newFromQty, updated_at: trx.fn.now() });

    await trx('inventory.stock_ledger').insert({
      id: newId(), variant_id: line.variant_id, store_id: transfer.from_store_id,
      movement_type: 'TRF_OUT', reference_id: transferId, reference_no: docNo,
      movement_date: transfer.transfer_date, qty_in: 0, qty_out: qty, unit_cost: mac,
      running_qty: newFromQty, running_value: Math.round(newFromQty * mac * 100) / 100,
      created_by: ctx.user.id,
    });

    // increase TO store using MAC from source
    const toBal = await trx('inventory.stock_balance').where({ variant_id: line.variant_id, store_id: transfer.to_store_id }).first();
    const oldToQty = toBal ? Number(toBal.quantity) : 0;
    const oldToCost = toBal ? Number(toBal.unit_cost) : 0;
    const newToQty = oldToQty + qty;
    const newToMac = newToQty > 0 ? (oldToQty * oldToCost + qty * mac) / newToQty : mac;

    if (toBal) {
      await trx('inventory.stock_balance')
        .where({ variant_id: line.variant_id, store_id: transfer.to_store_id })
        .update({ quantity: newToQty, unit_cost: newToMac, updated_at: trx.fn.now() });
    } else {
      await trx('inventory.stock_balance').insert({ id: newId(), variant_id: line.variant_id, store_id: transfer.to_store_id, quantity: newToQty, unit_cost: newToMac });
    }

    await trx('inventory.stock_ledger').insert({
      id: newId(), variant_id: line.variant_id, store_id: transfer.to_store_id,
      movement_type: 'TRF_IN', reference_id: transferId, reference_no: docNo,
      movement_date: transfer.transfer_date, qty_in: qty, qty_out: 0, unit_cost: mac,
      running_qty: newToQty, running_value: Math.round(newToQty * newToMac * 100) / 100,
      created_by: ctx.user.id,
    });

    // update line with the cost used
    await trx('inventory.store_transfer_line').where({ id: line.id }).update({ unit_cost: mac });
    await moveSerials(trx, { variantId: line.variant_id, fromStoreId: transfer.from_store_id, toStoreId: transfer.to_store_id, serials: line.serial_nos });
    await captureSerials(trx, { variantId: line.variant_id, toStoreId: transfer.to_store_id, transferLineId: line.id, serials: line.captured_serial_nos });
  }

  await trx('inventory.store_transfer')
    .where({ id: transferId })
    .update({ doc_no: docNo, state: 'posted', updated_at: trx.fn.now(), updated_by: ctx.user.id });
}

// ── Stock-take ──────────────────────────────────────────────────────────────

export interface StocktakeInput {
  storeId: string;
  countDate?: string;
  notes?: string | null;
}

export async function listStocktakes(db: Db, storeId?: string) {
  const q = db('inventory.stocktake as st')
    .join('inventory.store as s', 's.id', 'st.store_id')
    .select('st.*', 's.name as store_name', 's.code as store_code')
    .orderBy('st.created_at', 'desc');
  if (storeId) q.where('st.store_id', storeId);
  return q;
}

export async function getStocktake(db: Db, id: string) {
  const st = await db('inventory.stocktake as st')
    .join('inventory.store as s', 's.id', 'st.store_id')
    .select('st.*', 's.name as store_name', 's.code as store_code')
    .where('st.id', id)
    .first();
  if (!st) throw notFound('Stock-take');

  const lines = await db('inventory.stocktake_line as l')
    .join('inventory.item_variant as v', 'v.id', 'l.variant_id')
    .join('inventory.item as i', 'i.id', 'v.item_id')
    .select('l.*', 'v.code as variant_code', 'v.name as variant_name', 'v.serial_tracked', 'i.name as item_name', 'i.unit_of_measure')
    .where('l.stocktake_id', id)
    .orderBy('i.name');

  return { ...st, lines };
}

/** Create a stocktake and snapshot the current stock balances for the store. */
export async function createStocktake(db: Db, input: StocktakeInput, userId: string) {
  const store = await db('inventory.store').where({ id: input.storeId, active: true }).first('id');
  if (!store) throw notFound('Store');

  return db.transaction(async (trx) => {
    const [row] = await trx('inventory.stocktake')
      .insert({
        id: newId(),
        store_id: input.storeId,
        count_date: input.countDate ?? new Date().toISOString().slice(0, 10),
        notes: input.notes ?? null,
        state: 'draft',
        created_by: userId,
        updated_by: userId,
      })
      .returning('*');

    // snapshot current balances as the starting point for counting
    const balances = await trx('inventory.stock_balance').where({ store_id: input.storeId });
    for (const bal of balances) {
      await trx('inventory.stocktake_line').insert({
        id: newId(),
        stocktake_id: row.id,
        variant_id: bal.variant_id,
        system_qty: bal.quantity,
        counted_qty: bal.quantity, // default to system qty; MSK edits where count differs
        unit_cost: bal.unit_cost,
      });
    }

    return { ...row, lines_created: balances.length };
  });
}

/**
 * Serials on a stock-take line of a serial-tracked variant. A shortfall names the units
 * not found (enough of them that the register still fits the counted quantity); a
 * surplus may name the units found. No variance, no serials.
 */
export async function checkStocktakeSerials(
  db: Db, storeId: string, line: { variant_id: string; system_qty: unknown; counted_qty: unknown }, serials: string[], opts: { partial?: boolean } = {},
) {
  const variance = Number(line.counted_qty) - Number(line.system_qty);
  if (variance === 0 && serials.length) throw badRequest('Serial numbers are only recorded for a line whose count differs');
  if (variance < 0) return checkStockSerials(db, line.variant_id, storeId, -variance, serials, opts);
  return checkFoundSerials(db, line.variant_id, variance, serials);
}

export async function updateStocktakeLine(db: Db, lineId: string, countedQty: number, notes?: string | null, serialNos?: string[]) {
  const line = await db('inventory.stocktake_line as l')
    .join('inventory.stocktake as st', 'st.id', 'l.stocktake_id')
    .where('l.id', lineId).select('l.stocktake_id', 'l.variant_id', 'l.system_qty', 'l.serial_nos', 'st.store_id', 'st.state').first();
  if (!line) throw notFound('Stock-take line');
  if (!['draft', 'returned'].includes(line.state)) throw invalidState('Stock-take is not in draft state');

  // A new count changes what the serials mean (missing or found), so they are cleared unless sent again.
  const serials = serialNos !== undefined ? cleanSerials(serialNos) : [];
  // While drafting, a shortfall may name fewer units than it needs; submitting checks the full rule.
  await checkStocktakeSerials(db, line.store_id, { ...line, counted_qty: countedQty }, serials, { partial: true });

  const [row] = await db('inventory.stocktake_line')
    .where({ id: lineId })
    .update({ counted_qty: countedQty, notes: notes ?? null, serial_nos: serials })
    .returning('*');
  return row;
}

/** Called by workflow engine after DACO approves the stock-take. */
export async function postStocktake(trx: Trx, stocktakeId: string, ctx: Ctx): Promise<void> {
  const st = await trx('inventory.stocktake').where({ id: stocktakeId }).first();
  if (!st) throw notFound('Stock-take');

  const lines = await trx('inventory.stocktake_line as l')
    .join('inventory.item_variant as v', 'v.id', 'l.variant_id')
    .join('inventory.item as i', 'i.id', 'v.item_id')
    .where({ 'l.stocktake_id': stocktakeId })
    .select('l.*', 'i.name as item_name', 'v.name as variant_name');

  const store = await trx('inventory.store').where({ id: st.store_id }).first();
  const deptCode = store?.department_id
    ? ((await trx('core.org_unit').where({ id: store.department_id }).first('code'))?.code ?? 'COUNTY')
    : 'COUNTY';
  const fy = await trx('core.financial_year')
    .where('starts_on', '<=', st.count_date)
    .andWhere('ends_on', '>=', st.count_date)
    .first('code');
  const fyCode = fy?.code ?? new Date(st.count_date).getFullYear().toString();
  const docNo = await nextNumber(trx, 'STK', { DEPT: deptCode, FY: fyCode });

  // Stock can move between the count and posting (a delivery, an issue). The count found
  // `variance` more or fewer units than the books showed then, so that variance is applied to
  // the balance as it is now, rather than overwriting it with the counted quantity.
  // Check every line before any balance moves: a shortfall's named units are measured against the store as it is.
  const balances = new Map<string, { quantity: number; unit_cost: number } | undefined>();
  for (const line of lines) {
    const variance = Number(line.counted_qty) - Number(line.system_qty);
    if (variance === 0) continue;
    const bal = await trx('inventory.stock_balance')
      .where({ variant_id: line.variant_id, store_id: st.store_id })
      .forUpdate()
      .first();
    const current = Number(bal?.quantity ?? 0);
    if (current + variance < 0) {
      throw invalidState(
        `${line.item_name} (${line.variant_name}): the count is ${-variance} short, but only ${current} are in the store now ` +
        `(stock was issued or moved after the count). Recall the stock-take and count again.`,
      );
    }
    balances.set(line.id, bal && { quantity: current, unit_cost: Number(bal.unit_cost) });
    await checkStocktakeSerials(trx, st.store_id, line, line.serial_nos);
  }

  for (const line of lines) {
    const variance = Number(line.counted_qty) - Number(line.system_qty);
    if (variance === 0) continue; // no adjustment needed

    const serialArgs = { variantId: line.variant_id, storeId: st.store_id, stocktakeId, countDate: st.count_date, serials: line.serial_nos };
    if (variance < 0) await missingSerials(trx, serialArgs);
    else await foundSerials(trx, serialArgs);

    const bal = balances.get(line.id);
    const mac = bal ? bal.unit_cost : Number(line.unit_cost);
    const newQty = (bal?.quantity ?? 0) + variance;
    const newValue = Math.round(newQty * mac * 100) / 100;

    if (bal) {
      await trx('inventory.stock_balance')
        .where({ variant_id: line.variant_id, store_id: st.store_id })
        .update({ quantity: newQty, updated_at: trx.fn.now() });
    } else {
      await trx('inventory.stock_balance').insert({ id: newId(), variant_id: line.variant_id, store_id: st.store_id, quantity: newQty, unit_cost: mac });
    }

    // stock ledger entry for the adjustment
    await trx('inventory.stock_ledger').insert({
      id: newId(),
      variant_id: line.variant_id,
      store_id: st.store_id,
      movement_type: 'ADJ',
      reference_id: stocktakeId,
      reference_no: docNo,
      movement_date: st.count_date,
      qty_in: variance > 0 ? variance : 0,
      qty_out: variance < 0 ? Math.abs(variance) : 0,
      unit_cost: mac,
      running_qty: newQty,
      running_value: newValue,
      created_by: ctx.user.id,
    });
  }

  await trx('inventory.stocktake')
    .where({ id: stocktakeId })
    .update({ doc_no: docNo, state: 'posted', updated_at: trx.fn.now(), updated_by: ctx.user.id });
}
