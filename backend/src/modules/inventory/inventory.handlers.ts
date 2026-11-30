import type { Trx } from '../../platform/db.js';
import { invalidState } from '../../platform/errors.js';
import type { DocumentHandler } from '../workflow/registry.js';
import { registerDocumentType } from '../workflow/registry.js';
import { dayOf } from '../../utils/conventions.js';
import { registerAttachmentOwner } from '../files/files.service.js';
import { can } from '../iam/permissions.js';
import * as svc from './inventory.service.js';
import { checkReceiptSerials } from './serials.js';

const kes = (v: unknown) => Number(v ?? 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qty = (v: unknown) => Number(v ?? 0).toLocaleString('en-KE', { maximumFractionDigits: 3 });

// ── GRN — Goods Received Note ─────────────────────────────────────────────────
const grnHandler: DocumentHandler = {
  code: 'GRN',
  name: 'Receive goods into a store',
  module: 'inventory',
  permissionPrefix: 'inventory.grn',

  async load(trx: Trx, id: string) {
    const grn = await trx('inventory.grn as g')
      .join('inventory.store as s', 's.id', 'g.store_id')
      .where('g.id', id)
      .select('g.*', 's.name as store_name', 's.department_id')
      .first();
    if (!grn) throw invalidState('GRN not found');
    if (!['draft', 'returned', 'submitted'].includes(grn.state)) {
      throw invalidState('This GRN cannot be submitted');
    }
    const lines = await trx('inventory.grn_line').where({ grn_id: id });
    if (lines.length === 0) throw invalidState('GRN has no lines — add items before submitting');
    // Serials are optional, but any given must still be new (another GRN may have received them since).
    for (const l of lines) await checkReceiptSerials(trx, l.variant_id, Number(l.quantity), l.serial_nos);

    const totalValue = lines.reduce(
      (sum: number, l: { line_total: string | number }) => sum + Number(l.line_total),
      0,
    );

    return {
      documentNo: grn.doc_no ?? 'GRN-DRAFT',
      title: `GRN: ${grn.supplier_name} → ${grn.store_name}`,
      initiatorId: grn.created_by ?? '',
      departmentId: grn.department_id ?? null,
      amount: String(totalValue),
    };
  },

  async describe(trx: Trx, id: string) {
    const g = await trx('inventory.grn as g').leftJoin('inventory.store as s', 's.id', 'g.store_id') // left join: the store has department RLS.where('g.id', id)
      .first('g.doc_no', 'g.supplier_name', 'g.lpo_ref', 'g.received_on', 's.name as store_name');
    if (!g) return null;
    const lines = await trx('inventory.grn_line as l').join('inventory.item_variant as v', 'v.id', 'l.variant_id').join('inventory.item as i', 'i.id', 'v.item_id')
      .where('l.grn_id', id).orderBy('i.name').select('i.name as item', 'v.name as variant', 'l.quantity', 'l.unit_cost', 'l.line_total', 'l.serial_nos');
    const withSerials = lines.some((l) => l.serial_nos?.length);
    return {
      documentNo: g.doc_no ?? undefined,
      details: [
        { label: 'Store', value: g.store_name ?? '—' }, { label: 'Supplier', value: g.supplier_name },
        { label: 'LPO reference', value: g.lpo_ref ?? '—' }, { label: 'Date received', value: dayOf(g.received_on) },
      ],
      lines: {
        columns: ['Item', 'Variant', 'Quantity', 'Unit cost (KES)', 'Total (KES)', ...(withSerials ? ['Serial numbers'] : [])],
        rows: lines.map((l) => [l.item, l.variant, qty(l.quantity), kes(l.unit_cost), kes(l.line_total), ...(withSerials ? [(l.serial_nos ?? []).join(', ') || '—'] : [])]),
      },
    };
  },

  async post(trx: Trx, snapshot, p) {
    await svc.postGrn(trx, snapshot.id, p.ctx);
  },

  async onState(trx: Trx, id: string, state: string, info: { instanceId: string }) {
    const stateMap: Record<string, string> = {
      in_approval: 'in_approval',
      returned: 'returned',
      rejected: 'rejected',
      cancelled: 'cancelled',
    };
    const s = stateMap[state];
    if (s) await trx('inventory.grn').where({ id }).update({ state: s, updated_at: trx.fn.now() });
    if (state === 'posted') {
      await trx('inventory.grn').where({ id }).update({ state: 'posted', post_error: null, updated_at: trx.fn.now() });
      // Sync the final GRN number back to the workflow inbox
      const grn = await trx('inventory.grn').where({ id }).select('doc_no').first();
      if (grn?.doc_no) await trx('workflow.instance').where({ id: info.instanceId }).update({ document_no: grn.doc_no });
    }
  },
};

// ── OPB — Opening stock balance ───────────────────────────────────────────────
// Treated the same as GRN posting — reuses the same table, different movement_type in ledger
const opbHandler: DocumentHandler = {
  code: 'OPB',
  name: 'Load opening stock',
  module: 'inventory',
  permissionPrefix: 'inventory.grn',

  async load(trx: Trx, id: string) {
    const grn = await trx('inventory.grn as g')
      .join('inventory.store as s', 's.id', 'g.store_id')
      .where('g.id', id)
      .select('g.*', 's.name as store_name', 's.department_id')
      .first();
    if (!grn) throw invalidState('Opening balance document not found');

    return {
      documentNo: grn.doc_no ?? 'OPB-DRAFT',
      title: `Opening stock: ${grn.store_name}`,
      initiatorId: grn.created_by ?? '',
      departmentId: grn.department_id ?? null,
    };
  },

  async post(trx: Trx, snapshot, p) {
    await svc.postGrn(trx, snapshot.id, p.ctx);
  },

  async onState(trx: Trx, id: string, state: string) {
    const s = { in_approval: 'in_approval', returned: 'returned', rejected: 'rejected', cancelled: 'cancelled', posted: 'posted' }[state];
    if (s) await trx('inventory.grn').where({ id }).update({ state: s, updated_at: trx.fn.now() });
  },
};

// ── REQ — Stock Requisition ───────────────────────────────────────────────────
const reqHandler: DocumentHandler = {
  code: 'REQ',
  name: 'Request stock from a store',
  module: 'inventory',
  permissionPrefix: 'inventory.requisition',

  async load(trx: Trx, id: string) {
    const req = await trx('inventory.requisition as r')
      .leftJoin('core.org_unit as d', 'd.id', 'r.requesting_dept_id')
      .where('r.id', id)
      .select('r.*', 'd.name as dept_name')
      .first();
    if (!req) throw invalidState('Requisition not found');
    if (!['draft', 'returned', 'submitted'].includes(req.state)) {
      throw invalidState('This requisition cannot be submitted');
    }
    const lines = await trx('inventory.requisition_line').where({ requisition_id: id });
    if (lines.length === 0) throw invalidState('Requisition has no lines — add items before submitting');

    const totalQty = lines.reduce((s: number, l: { qty_requested: string | number }) => s + Number(l.qty_requested), 0);

    return {
      documentNo: req.doc_no ?? 'REQ-DRAFT',
      title: `REQ: ${req.dept_name ?? 'Unknown dept'} needs ${totalQty} units`,
      initiatorId: req.created_by ?? '',
      departmentId: req.requesting_dept_id ?? null,
    };
  },

  async describe(trx: Trx, id: string) {
    const r = await trx('inventory.requisition as r').leftJoin('inventory.store as s', 's.id', 'r.store_id').leftJoin('core.org_unit as d', 'd.id', 'r.requesting_dept_id')
      .where('r.id', id).first('r.doc_no', 'r.purpose', 'r.required_by', 's.name as store_name', 'd.name as dept_name');
    if (!r) return null;
    const lines = await trx('inventory.requisition_line as l').join('inventory.item_variant as v', 'v.id', 'l.variant_id').join('inventory.item as i', 'i.id', 'v.item_id')
      .where('l.requisition_id', id).orderBy('i.name').select('i.name as item', 'v.name as variant', 'l.qty_requested', 'l.qty_issued');
    return {
      documentNo: r.doc_no ?? undefined,
      details: [
        { label: 'Requesting department', value: r.dept_name ?? '—' }, { label: 'Issued from', value: r.store_name ?? '—' },
        { label: 'Purpose', value: r.purpose ?? '—' }, { label: 'Required by', value: dayOf(r.required_by) },
      ],
      lines: { columns: ['Item', 'Variant', 'Requested', 'Issued'], rows: lines.map((l) => [l.item, l.variant, qty(l.qty_requested), qty(l.qty_issued)]) },
    };
  },

  async post(trx: Trx, snapshot, p) {
    await svc.postRequisition(trx, snapshot.id, p.ctx);
  },

  async onState(trx: Trx, id: string, state: string) {
    const map: Record<string, string> = {
      in_approval: 'in_approval', returned: 'returned',
      rejected: 'rejected', cancelled: 'cancelled',
    };
    const s = map[state];
    if (s) await trx('inventory.requisition').where({ id }).update({ state: s, updated_at: trx.fn.now() });
    if (state === 'posted') {
      // postRequisition already sets state to 'open' — nothing extra needed
    }
  },
};

// ── STK — Stock-take ──────────────────────────────────────────────────────────
const stkHandler: DocumentHandler = {
  code: 'STK',
  name: 'Approve a stock-take',
  module: 'inventory',
  permissionPrefix: 'inventory.stocktake',

  async load(trx: Trx, id: string) {
    const st = await trx('inventory.stocktake as st')
      .join('inventory.store as s', 's.id', 'st.store_id')
      .where('st.id', id)
      .select('st.*', 's.name as store_name', 's.department_id')
      .first();
    if (!st) throw invalidState('Stock-take not found');
    if (!['draft', 'returned', 'submitted'].includes(st.state)) {
      throw invalidState('This stock-take cannot be submitted');
    }
    const lines = await trx('inventory.stocktake_line').where({ stocktake_id: id });
    const variances = lines.filter((l: any) => Number(l.counted_qty) !== Number(l.system_qty));
    // A shortfall of a serial-tracked item must name enough of the missing units.
    for (const l of variances) await svc.checkStocktakeSerials(trx, st.store_id, l, l.serial_nos);

    return {
      documentNo: st.doc_no ?? 'STK-DRAFT',
      title: `Stock-take: ${st.store_name} — ${variances.length} variance(s)`,
      initiatorId: st.created_by ?? '',
      departmentId: st.department_id ?? null,
    };
  },

  async describe(trx: Trx, id: string) {
    const t = await trx('inventory.stocktake as t').leftJoin('inventory.store as s', 's.id', 't.store_id').where('t.id', id).first('t.doc_no', 't.count_date', 's.name as store_name');
    if (!t) return null;
    const lines = await trx('inventory.stocktake_line as l').join('inventory.item_variant as v', 'v.id', 'l.variant_id').join('inventory.item as i', 'i.id', 'v.item_id')
      .where('l.stocktake_id', id).whereRaw('l.counted_qty <> l.system_qty').orderBy('i.name')
      .select('i.name as item', 'v.name as variant', 'l.system_qty', 'l.counted_qty', 'l.variance');
    return {
      documentNo: t.doc_no ?? undefined,
      details: [{ label: 'Store', value: t.store_name ?? '—' }, { label: 'Count date', value: dayOf(t.count_date) }],
      lines: { columns: ['Item', 'Variant', 'System', 'Counted', 'Difference'], rows: lines.map((l) => [l.item, l.variant, qty(l.system_qty), qty(l.counted_qty), qty(l.variance)]) },
    };
  },

  async post(trx: Trx, snapshot, p) {
    await svc.postStocktake(trx, snapshot.id, p.ctx);
  },

  async onState(trx: Trx, id: string, state: string) {
    const map: Record<string, string> = {
      in_approval: 'in_approval', returned: 'returned',
      rejected: 'rejected', cancelled: 'cancelled',
    };
    const s = map[state];
    if (s) await trx('inventory.stocktake').where({ id }).update({ state: s, updated_at: trx.fn.now() });
    if (state === 'posted') {
      await trx('inventory.stocktake').where({ id }).update({ state: 'posted', post_error: null, updated_at: trx.fn.now() });
    }
  },
};

/** Call once at application startup. */
export function registerInventoryHandlers(): void {
  registerDocumentType(grnHandler);
  registerDocumentType(opbHandler);
  registerDocumentType(reqHandler);
  registerDocumentType(stkHandler);

  // Attachment owner: anyone who can view inventory.grn.view may read attachments;
  // anyone who created the GRN (or has create permission) may attach files
  registerAttachmentOwner('inventory.grn', {
    canView: (ctx, _ownerId) => can(ctx.user, 'inventory.grn.view'),
    canAttach: (ctx, _ownerId) => can(ctx.user, 'inventory.grn.create'),
  });

  registerAttachmentOwner('inventory.requisition', {
    canView: (ctx, _ownerId) => can(ctx.user, 'inventory.requisition.view'),
    canAttach: (ctx, _ownerId) => can(ctx.user, 'inventory.requisition.create'),
  });
}
