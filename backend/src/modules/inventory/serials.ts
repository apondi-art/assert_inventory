import type { Db, Trx } from '../../platform/db.js';
import { badRequest, conflict, notFound } from '../../platform/errors.js';
import { newId } from '../../utils/conventions.js';

/**
 * Serial numbers for stock items (issue #33).
 *
 * Variants marked `serial_tracked` are counted in whole units. Recording a unit's
 * serial is optional, so a store can hold units with and without one:
 *  - a GRN line may list up to one serial per unit received;
 *  - posting the GRN adds those to the serial register in that store;
 *  - anything that takes stock out of a store (issue, store transfer, stock-take
 *    shortfall, stock write-off) names the recorded units that leave;
 *  - an issue or store transfer can also capture the serials of units that leave
 *    with none on record (#57); posting adds them to the register.
 *
 * The register must never show more units in stock than the stock balance. So a
 * document taking `qty` units out must name at least `qty - unrecorded` of them,
 * where `unrecorded` is the units in the store with no serial on record.
 *
 * Serials are matched without regard to case ("abc-1" is "ABC-1").
 */

export const MAX_SERIALS_PER_LINE = 5000;

interface VariantRow { id: string; name: string; serial_tracked: boolean }

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (xs: string[]) => (xs.length > 5 ? `${xs.slice(0, 5).join(', ')} and ${xs.length - 5} more` : xs.join(', '));
const upper = (xs: string[]) => xs.map((s) => s.toUpperCase());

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

function notTracked(v: VariantRow, serials: string[]) {
  if (serials.length) throw badRequest(`${v.name} is not tracked by serial number`, [{ field: 'serialNos', message: 'Not tracked by serial number' }]);
}

function notMoreThan(v: VariantRow, serials: string[], qty: number) {
  if (serials.length > qty) throw badRequest(`${plural(serials.length, 'serial number')} given for ${plural(qty, 'unit')} of ${v.name}`, [{ field: 'serialNos', message: 'More serial numbers than units' }]);
}

/** Units of a variant in a store, and how many of them have a serial on record. */
export async function serialStock(db: Db, variantId: string, storeId: string) {
  const bal = await db('inventory.stock_balance').where({ variant_id: variantId, store_id: storeId }).first('quantity');
  const row = await db('inventory.serial_unit').where({ variant_id: variantId, store_id: storeId, status: 'in_stock' }).count({ n: '*' }).first();
  const balance = Number(bal?.quantity ?? 0);
  const recorded = Number(row?.n ?? 0);
  return { balance, recorded, unrecorded: Math.max(0, balance - recorded) };
}

/**
 * Serials on a GRN line: optional, at most one per unit, and none already in the
 * register for this variant.
 */
export async function checkReceiptSerials(db: Db, variantId: string, qty: number, serials: string[]) {
  const v = await variant(db, variantId);
  if (!v.serial_tracked) return notTracked(v, serials);
  wholeUnits(v, qty);
  notMoreThan(v, serials, qty);
  await notOnRegister(db, v, serials, (t) => `${v.name}: already received, serial ${t}`);
}

/** Serials not yet on the register for this variant, in any status. */
async function notOnRegister(db: Db, v: VariantRow, serials: string[], message: (taken: string) => string) {
  if (!serials.length) return;
  const taken = await db('inventory.serial_unit')
    .where({ variant_id: v.id })
    .whereIn(db.raw('upper(serial_no)') as any, upper(serials))
    .pluck('serial_no');
  if (taken.length) throw conflict(message(list(taken)));
}

/**
 * Serials on anything that takes `qty` units out of `storeId` (issue, transfer,
 * stock-take shortfall, write-off). Each must be in stock there. Enough must be named
 * that the units left with a serial still fit in what is left of the balance; `partial`
 * (a draft that is still being filled in) skips that minimum.
 *
 * `captured` are serials typed for units leaving with none on record (issues and
 * transfers only). They must be new to the register, and together with the named
 * units are at most one per unit. They come out of the unrecorded units, which the
 * minimum already leaves room for.
 */
export async function checkStockSerials(
  db: Db, variantId: string, storeId: string, qty: number, serials: string[],
  opts: { partial?: boolean; captured?: string[] } = {},
) {
  const captured = opts.captured ?? [];
  const v = await variant(db, variantId);
  if (!v.serial_tracked) return notTracked(v, [...serials, ...captured]);
  wholeUnits(v, qty);
  notMoreThan(v, [...serials, ...captured], qty);
  if (captured.length) {
    const named = new Set(upper(serials));
    const both = captured.filter((s) => named.has(s.toUpperCase()));
    if (both.length) throw badRequest(`${v.name}: serial ${list(both)} is both chosen from stock and typed as new`, [{ field: 'capturedSerialNos', message: 'Already chosen from stock' }]);
    // Point to the picker only when the unit is there to pick.
    const here = await db('inventory.serial_unit')
      .where({ variant_id: variantId, store_id: storeId, status: 'in_stock' })
      .whereIn(db.raw('upper(serial_no)') as any, upper(captured)).first('id');
    await notOnRegister(db, v, captured, (t) => `${v.name}: serial ${t} is already on the register. `
      + (here ? 'Choose it from stock instead of typing it.' : 'Check the serial; a unit is recorded only once.'));
  }
  if (serials.length) {
    const inStock = new Set(upper(await db('inventory.serial_unit')
      .where({ variant_id: variantId, store_id: storeId, status: 'in_stock' })
      .whereIn(db.raw('upper(serial_no)') as any, upper(serials))
      .pluck('serial_no')));
    const missing = serials.filter((s) => !inStock.has(s.toUpperCase()));
    if (missing.length) throw conflict(`${v.name}: not in stock in this store, serial ${list(missing)}`);
  }
  if (opts.partial) return;
  const { unrecorded } = await serialStock(db, variantId, storeId);
  const need = qty - unrecorded;
  if (serials.length < need) {
    throw badRequest(
      `${v.name}: choose at least ${plural(need, 'serial number')} (${serials.length} chosen). `
      + `Only ${plural(unrecorded, 'unit')} in this store ${unrecorded === 1 ? 'has' : 'have'} no serial number on record.`,
      [{ field: 'serialNos', message: `At least ${need} serial numbers` }],
    );
  }
}

/**
 * Serials of units found on a stock-take (a surplus). Optional, at most one per unit
 * found. A serial may be new, or one this variant has marked missing (it turned up);
 * any other serial already on the register is refused.
 */
export async function checkFoundSerials(db: Db, variantId: string, qty: number, serials: string[]) {
  const v = await variant(db, variantId);
  if (!v.serial_tracked) return notTracked(v, serials);
  wholeUnits(v, qty);
  notMoreThan(v, serials, qty);
  if (!serials.length) return;
  const taken = await db('inventory.serial_unit')
    .where({ variant_id: variantId }).whereNot({ status: 'missing' })
    .whereIn(db.raw('upper(serial_no)') as any, upper(serials))
    .pluck('serial_no');
  if (taken.length) throw conflict(`${v.name}: already on the register, serial ${list(taken)}`);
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
    .whereIn(trx.raw('upper(serial_no)') as any, upper(serials));
}

/** Take named units out of a store: issued, missing on a count, or written off. */
async function takeOut(trx: Trx, variantId: string, storeId: string, serials: string[], set: Record<string, unknown>) {
  if (!serials.length) return;
  const n = await bySerials(trx, variantId, storeId, serials)
    .update({ ...set, store_id: null, last_store_id: storeId, updated_at: trx.fn.now() });
  if (n !== serials.length) throw conflict('Some of the chosen serial numbers are no longer in stock in this store');
}

/** Mark units as issued out of the store. */
export function issueSerials(trx: Trx, a: { variantId: string; storeId: string; issueLineId: string; issuedOn: string | Date; serials: string[] }) {
  return takeOut(trx, a.variantId, a.storeId, a.serials, { status: 'issued', issue_line_id: a.issueLineId, issued_on: a.issuedOn });
}

/** Mark units a stock-take could not find as missing. */
export function missingSerials(trx: Trx, a: { variantId: string; storeId: string; stocktakeId: string; countDate: string | Date; serials: string[] }) {
  return takeOut(trx, a.variantId, a.storeId, a.serials, { status: 'missing', stocktake_id: a.stocktakeId, removed_on: a.countDate });
}

/** Mark units written off as lost, damaged or expired. */
export function writeOffSerials(trx: Trx, a: { variantId: string; storeId: string; stockLossId: string; lossDate: string | Date; serials: string[] }) {
  return takeOut(trx, a.variantId, a.storeId, a.serials, { status: 'written_off', stock_loss_id: a.stockLossId, removed_on: a.lossDate });
}

/** Put units a stock-take found into the store: a unit marked missing comes back, others are added. */
export async function foundSerials(trx: Trx, a: { variantId: string; storeId: string; stocktakeId: string; countDate: string | Date; serials: string[] }) {
  if (!a.serials.length) return;
  const back = await trx('inventory.serial_unit')
    .where({ variant_id: a.variantId, status: 'missing' })
    .whereIn(trx.raw('upper(serial_no)') as any, upper(a.serials))
    .update({ status: 'in_stock', store_id: a.storeId, stocktake_id: a.stocktakeId, removed_on: null, updated_at: trx.fn.now() })
    .returning('serial_no');
  const returned = new Set(upper(back.map((r: { serial_no: string }) => r.serial_no)));
  const fresh = a.serials.filter((s) => !returned.has(s.toUpperCase()));
  if (fresh.length) {
    await trx('inventory.serial_unit').insert(fresh.map((serial_no) => ({
      id: newId(), variant_id: a.variantId, serial_no, status: 'in_stock', store_id: a.storeId, stocktake_id: a.stocktakeId, received_on: a.countDate,
    })));
  }
}

/**
 * Record units that left a store with no serial on record: issued to a department, or
 * moved into another store. Their receipt date is unknown.
 */
export async function captureSerials(
  trx: Trx,
  a: { variantId: string; serials: string[] }
    & ({ issueLineId: string; issuedOn: string | Date; fromStoreId: string } | { transferLineId: string; toStoreId: string }),
) {
  if (!a.serials.length) return;
  const where = 'issueLineId' in a
    ? { status: 'issued', store_id: null, last_store_id: a.fromStoreId, issue_line_id: a.issueLineId, issued_on: a.issuedOn }
    : { status: 'in_stock', store_id: a.toStoreId, transfer_line_id: a.transferLineId };
  await trx('inventory.serial_unit').insert(a.serials.map((serial_no) => ({
    id: newId(), variant_id: a.variantId, serial_no, received_on: null, ...where,
  })));
}

/** Move units between stores. */
export async function moveSerials(trx: Trx, a: { variantId: string; fromStoreId: string; toStoreId: string; serials: string[] }) {
  if (!a.serials.length) return;
  const n = await bySerials(trx, a.variantId, a.fromStoreId, a.serials).update({ store_id: a.toStoreId, updated_at: trx.fn.now() });
  if (n !== a.serials.length) throw conflict('Some of the chosen serial numbers are no longer in stock in the source store');
}

export type SerialStatus = 'in_stock' | 'issued' | 'missing' | 'written_off';
export interface SerialFilter { variantId?: string; storeId?: string; status?: SerialStatus; q?: string; limit?: number; offset?: number }

export const SERIAL_PAGE_DEFAULT = 100;
export const SERIAL_PAGE_MAX = 500;

/**
 * The serial register: where each unit is, and which documents moved it. Paged:
 * `total` counts every match, so a caller can say when there are more than it shows.
 * With a variant, `tracked` says whether it is serial-tracked; with a store too, `stock`
 * says how many units there have no serial.
 */
export async function listSerials(db: Db, f: SerialFilter) {
  const base = db('inventory.serial_unit as u');
  if (f.variantId) base.where('u.variant_id', f.variantId);
  if (f.storeId) base.where('u.store_id', f.storeId);
  if (f.status) base.where('u.status', f.status);
  if (f.q?.trim()) base.whereRaw('upper(u.serial_no) LIKE ?', [`%${f.q.trim().toUpperCase().replace(/[\\%_]/g, '\\$&')}%`]);

  const limit = Math.min(f.limit ?? SERIAL_PAGE_DEFAULT, SERIAL_PAGE_MAX);
  const offset = f.offset ?? 0;
  const [rows, count] = await Promise.all([
    base.clone()
      .join('inventory.item_variant as v', 'v.id', 'u.variant_id')
      .join('inventory.item as i', 'i.id', 'v.item_id')
      .leftJoin('inventory.store as s', 's.id', db.raw('coalesce(u.store_id, u.last_store_id)'))
      .leftJoin('inventory.grn_line as gl', 'gl.id', 'u.grn_line_id')
      .leftJoin('inventory.grn as g', 'g.id', 'gl.grn_id')
      .leftJoin('inventory.issue_line as il', 'il.id', 'u.issue_line_id')
      .leftJoin('inventory.issue as iss', 'iss.id', 'il.issue_id')
      .leftJoin('inventory.requisition as r', 'r.id', 'iss.requisition_id')
      .leftJoin('core.org_unit as d', 'd.id', 'r.requesting_dept_id')
      .leftJoin('inventory.stocktake as st', 'st.id', 'u.stocktake_id')
      .leftJoin('inventory.store_transfer_line as tl', 'tl.id', 'u.transfer_line_id')
      .leftJoin('inventory.store_transfer as tr', 'tr.id', 'tl.transfer_id')
      .select(
        'u.id', 'u.serial_no', 'u.status', 'u.received_on', 'u.issued_on', 'u.removed_on', 'u.asset_reg_id', 'u.variant_id',
        'v.code as variant_code', 'v.name as variant_name', 'i.name as item_name',
        'u.store_id', 's.name as store_name',
        'g.id as grn_id', 'g.doc_no as grn_doc_no',
        'iss.id as issue_id', 'iss.doc_no as issue_doc_no', 'r.id as requisition_id', 'd.name as issued_to_dept',
        'u.stocktake_id', 'st.doc_no as stocktake_doc_no', 'u.stock_loss_id',
        'tr.id as transfer_id', 'tr.doc_no as transfer_doc_no',
      )
      .orderBy([{ column: 'i.name' }, { column: 'v.name' }, { column: 'u.serial_no' }])
      .limit(limit).offset(offset),
    base.clone().count({ n: '*' }).first(),
  ]);
  const tracked = f.variantId ? !!(await db('inventory.item_variant').where({ id: f.variantId }).first('serial_tracked'))?.serial_tracked : null;
  const stock = f.variantId && f.storeId ? await serialStock(db, f.variantId, f.storeId) : null;
  return { rows, total: Number(count?.n ?? 0), limit, offset, tracked, stock };
}
