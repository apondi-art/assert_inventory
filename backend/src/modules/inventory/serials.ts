import type { Db, Trx } from '../../platform/db.js';
import { badRequest, conflict, invalidState, notFound } from '../../platform/errors.js';
import { newId } from '../../utils/conventions.js';

/**
 * Serial numbers for stock items (issue #33).
 *
 * Variants marked `serial_tracked` are counted in whole units, and each unit has
 * a serial number:
 *  - a GRN line lists the serials received (all of them before it is submitted);
 *  - posting the GRN adds them to the serial register in that store;
 *  - an issue or a store transfer names the serials that move, which must be in
 *    stock in the store they leave.
 * Serials are matched without regard to case ("abc-1" is "ABC-1").
 */

export const MAX_SERIALS_PER_LINE = 5000;

interface VariantRow { id: string; name: string; serial_tracked: boolean }

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (xs: string[]) => (xs.length > 5 ? `${xs.slice(0, 5).join(', ')} and ${xs.length - 5} more` : xs.join(', '));

/** Trim, drop blanks and refuse repeats. Order is kept, so unit 1 gets serial 1. */
export function cleanSerials(raw: readonly string[] | null | undefined): string[] {
  const out = (raw ?? []).map((s) => s.trim()).filter(Boolean);
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const s of out) { const k = s.toUpperCase(); if (seen.has(k)) repeated.add(s); seen.add(k); }
  if (repeated.size) throw badRequest(`Serial number listed more than once: ${list([...repeated])}`, [{ field: 'serialNos', message: 'Each serial number may appear once' }]);
  if (out.length > MAX_SERIALS_PER_LINE) throw badRequest(`At most ${MAX_SERIALS_PER_LINE} serial numbers per line`);
  return out;
}

async function variant(db: Db, variantId: string): Promise<VariantRow> {
  const v = await db('inventory.item_variant').where({ id: variantId }).first('id', 'name', 'serial_tracked');
  if (!v) throw notFound('Variant');
  return v;
}

function wholeUnits(v: VariantRow, qty: number) {
  if (!Number.isInteger(qty)) throw badRequest(`${v.name} is tracked by serial number, so the quantity must be a whole number`, [{ field: 'quantity', message: 'Whole units only' }]);
}

/**
 * Serials on a GRN line. While drafting there may be fewer than the quantity;
 * `complete` (submit / post) needs exactly one per unit. None may already be in
 * the register for this variant.
 */
export async function checkReceiptSerials(db: Db, variantId: string, qty: number, serials: string[], opts: { complete: boolean }) {
  const v = await variant(db, variantId);
  if (!v.serial_tracked) {
    if (serials.length) throw badRequest(`${v.name} is not tracked by serial number`, [{ field: 'serialNos', message: 'Not tracked by serial number' }]);
    return;
  }
  wholeUnits(v, qty);
  if (serials.length > qty) throw badRequest(`${plural(serials.length, 'serial number')} given for ${plural(qty, 'unit')} of ${v.name}`, [{ field: 'serialNos', message: 'More serial numbers than units' }]);
  if (opts.complete && serials.length < qty) throw invalidState(`${v.name}: enter a serial number for each unit (${serials.length} of ${qty} entered)`);
  if (!serials.length) return;
  const taken = await db('inventory.serial_unit')
    .where({ variant_id: variantId })
    .whereIn(db.raw('upper(serial_no)') as any, serials.map((s) => s.toUpperCase()))
    .pluck('serial_no');
  if (taken.length) throw conflict(`${v.name}: already received, serial ${list(taken)}`);
}

/** Serials on an issue or transfer line: one per unit, each in stock in `storeId`. */
export async function checkStockSerials(db: Db, variantId: string, storeId: string, qty: number, serials: string[]) {
  const v = await variant(db, variantId);
  if (!v.serial_tracked) {
    if (serials.length) throw badRequest(`${v.name} is not tracked by serial number`, [{ field: 'serialNos', message: 'Not tracked by serial number' }]);
    return;
  }
  wholeUnits(v, qty);
  if (serials.length !== qty) throw badRequest(`${v.name}: choose ${plural(qty, 'serial number')}, one for each unit (${serials.length} chosen)`, [{ field: 'serialNos', message: 'One serial number per unit' }]);
  const inStock = new Set((await db('inventory.serial_unit')
    .where({ variant_id: variantId, store_id: storeId, status: 'in_stock' })
    .whereIn(db.raw('upper(serial_no)') as any, serials.map((s) => s.toUpperCase()))
    .pluck('serial_no')).map((s: string) => s.toUpperCase()));
  const missing = serials.filter((s) => !inStock.has(s.toUpperCase()));
  if (missing.length) throw conflict(`${v.name}: not in stock in this store, serial ${list(missing)}`);
}

/** Add received units to the register. Returns the new unit ids in serial order. */
export async function receiveSerials(trx: Trx, a: { variantId: string; storeId: string; grnLineId: string; receivedOn: string | Date; serials: string[] }) {
  if (!a.serials.length) return [];
  const rows = a.serials.map((serial_no) => ({
    id: newId(), variant_id: a.variantId, serial_no, status: 'in_stock', store_id: a.storeId, grn_line_id: a.grnLineId, received_on: a.receivedOn,
  }));
  await trx('inventory.serial_unit').insert(rows);
  return rows.map((r) => r.id);
}

function bySerials(trx: Trx, variantId: string, storeId: string, serials: string[]) {
  return trx('inventory.serial_unit')
    .where({ variant_id: variantId, store_id: storeId, status: 'in_stock' })
    .whereIn(trx.raw('upper(serial_no)') as any, serials.map((s) => s.toUpperCase()));
}

/** Mark units as issued out of the store. */
export async function issueSerials(trx: Trx, a: { variantId: string; storeId: string; issueLineId: string; issuedOn: string | Date; serials: string[] }) {
  if (!a.serials.length) return;
  const n = await bySerials(trx, a.variantId, a.storeId, a.serials)
    .update({ status: 'issued', store_id: null, issue_line_id: a.issueLineId, issued_on: a.issuedOn, updated_at: trx.fn.now() });
  if (n !== a.serials.length) throw conflict('Some of the chosen serial numbers are no longer in stock in this store');
}

/** Move units between stores. */
export async function moveSerials(trx: Trx, a: { variantId: string; fromStoreId: string; toStoreId: string; serials: string[] }) {
  if (!a.serials.length) return;
  const n = await bySerials(trx, a.variantId, a.fromStoreId, a.serials).update({ store_id: a.toStoreId, updated_at: trx.fn.now() });
  if (n !== a.serials.length) throw conflict('Some of the chosen serial numbers are no longer in stock in the source store');
}

export interface SerialFilter { variantId?: string; storeId?: string; status?: 'in_stock' | 'issued'; q?: string; limit?: number }

/** The serial register: where each unit is, and which documents moved it. */
export async function listSerials(db: Db, f: SerialFilter) {
  const q = db('inventory.serial_unit as u')
    .join('inventory.item_variant as v', 'v.id', 'u.variant_id')
    .join('inventory.item as i', 'i.id', 'v.item_id')
    .leftJoin('inventory.store as s', 's.id', 'u.store_id')
    .leftJoin('inventory.grn_line as gl', 'gl.id', 'u.grn_line_id')
    .leftJoin('inventory.grn as g', 'g.id', 'gl.grn_id')
    .leftJoin('inventory.issue_line as il', 'il.id', 'u.issue_line_id')
    .leftJoin('inventory.issue as iss', 'iss.id', 'il.issue_id')
    .leftJoin('inventory.requisition as r', 'r.id', 'iss.requisition_id')
    .leftJoin('core.org_unit as d', 'd.id', 'r.requesting_dept_id')
    .select(
      'u.id', 'u.serial_no', 'u.status', 'u.received_on', 'u.issued_on', 'u.asset_reg_id', 'u.variant_id',
      'v.code as variant_code', 'v.name as variant_name', 'i.name as item_name',
      'u.store_id', 's.name as store_name',
      'g.id as grn_id', 'g.doc_no as grn_doc_no',
      'iss.id as issue_id', 'iss.doc_no as issue_doc_no', 'r.id as requisition_id', 'd.name as issued_to_dept',
    )
    .orderBy([{ column: 'i.name' }, { column: 'v.name' }, { column: 'u.serial_no' }])
    .limit(Math.min(f.limit ?? 500, 2000));
  if (f.variantId) q.where('u.variant_id', f.variantId);
  if (f.storeId) q.where('u.store_id', f.storeId);
  if (f.status) q.where('u.status', f.status);
  if (f.q?.trim()) q.whereRaw('upper(u.serial_no) LIKE ?', [`%${f.q.trim().toUpperCase().replace(/[\\%_]/g, '\\$&')}%`]);
  return q;
}
