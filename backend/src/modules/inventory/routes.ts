import { z } from 'zod';
import { api } from '../../platform/http.js';
import { db } from '../../platform/db.js';
import { idParam } from '../../platform/schemas.js';
import * as svc from './inventory.service.js';
import { listSerials, MAX_SERIALS_PER_LINE, SERIAL_PAGE_MAX } from './serials.js';
import { registerDataset } from '../reporting/datasets.js';
import { scopeFor } from '../iam/permissions.js';
import { audit } from '../audit/audit.service.js';
import type { Ctx } from '../../platform/context.js';
import type { Db } from '../../platform/db.js';

/** Run a master-data write and its audit event in one transaction. */
async function audited<T extends { id?: string }>(ctx: Ctx, objectType: string, after: unknown, fn: (trx: Db) => Promise<T>): Promise<T> {
  return db.transaction(async (trx) => {
    const out = await fn(trx);
    await audit(trx, ctx, { action: 'create', objectType, objectId: out?.id, after });
    return out;
  });
}

const serialNos = z.array(z.string().trim().max(100)).max(MAX_SERIALS_PER_LINE);

const a = api('/inventory');
export const inventoryRouter = a.router;

// ── Item categories ────────────────────────────────────────────────────────

a.get('/categories', {
  summary: 'List item categories',
  permission: 'inventory.item.view',
  handler: () => svc.listCategories(db),
});

a.post('/categories', {
  summary: 'Create item category',
  permission: 'inventory.item.create',
  body: z.object({
    code: z.string().trim().min(2).max(20),
    name: z.string().trim().min(2),
    description: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => audited(ctx, 'item_category', body, (trx) => svc.createCategory(trx, body, ctx.user.id)),
});

// ── Items ──────────────────────────────────────────────────────────────────

a.get('/items', {
  summary: 'List stock items',
  permission: 'inventory.item.view',
  query: z.object({ categoryId: z.string().uuid().optional() }),
  handler: ({ query }) => svc.listItems(db, query.categoryId),
});

a.get('/items/:id', {
  summary: 'Item detail with variants',
  permission: 'inventory.item.view',
  params: idParam,
  handler: ({ params }) => svc.getItem(db, params.id),
});

a.post('/items', {
  summary: 'Create stock item',
  permission: 'inventory.item.create',
  body: z.object({
    code: z.string().trim().min(2).max(30),
    name: z.string().trim().min(2),
    categoryId: z.string().uuid(),
    unitOfMeasure: z.string().trim().min(1),
    description: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => audited(ctx, 'stock_item', body, (trx) => svc.createItem(trx, body, ctx.user.id)),
});

// ── Variants ───────────────────────────────────────────────────────────────

a.get('/items/:id/variants', {
  summary: 'List variants for an item',
  permission: 'inventory.item.view',
  params: idParam,
  handler: ({ params }) => svc.listVariants(db, params.id),
});

a.post('/items/:id/variants', {
  summary: 'Add a variant to an item',
  permission: 'inventory.item.create',
  params: idParam,
  body: z.object({
    code: z.string().trim().min(2).max(40),
    name: z.string().trim().min(2),
    make: z.string().trim().optional().nullable(),
    model: z.string().trim().optional().nullable(),
    specification: z.string().trim().optional().nullable(),
    reorderLevel: z.number().min(0).optional(),
    capitalisationFlag: z.boolean().optional(),
    capitalisationThreshold: z.number().positive().optional().nullable(),
    assetClassCode: z.string().optional().nullable(),
    serialTracked: z.boolean().optional(),
  }),
  handler: ({ ctx, params, body }) =>
    audited(ctx, 'item_variant', body, (trx) => svc.createVariant(trx, { ...body, itemId: params.id }, ctx.user.id)),
});

// ── Stores ─────────────────────────────────────────────────────────────────

a.get('/stores', {
  summary: 'List stores',
  permission: 'inventory.store.view',
  handler: () => svc.listStores(db),
});

a.post('/stores', {
  summary: 'Create a store',
  permission: 'inventory.store.create',
  body: z.object({
    code: z.string().trim().min(2).max(20),
    name: z.string().trim().min(2),
    storeType: z.enum(['main', 'departmental']),
    departmentId: z.string().uuid().optional().nullable(),
    location: z.string().trim().optional().nullable(),
    keeperId: z.string().uuid().optional().nullable(),
  }),
  handler: ({ ctx, body }) => audited(ctx, 'store', body, (trx) => svc.createStore(trx, body, ctx.user.id)),
});

// ── Serial numbers ──────────────────────────────────────────────────────────

a.get('/serials', {
  summary: 'Serial-numbered units: where each one is and which documents received and issued it',
  permission: 'inventory.item.view',
  query: z.object({
    variantId: z.string().uuid().optional(),
    storeId: z.string().uuid().optional(),
    status: z.enum(['in_stock', 'issued', 'missing', 'written_off']).optional(),
    q: z.string().trim().max(100).optional(),
    limit: z.coerce.number().int().min(1).max(SERIAL_PAGE_MAX).optional(),
    offset: z.coerce.number().int().min(0).optional(),
  }),
  handler: ({ query }) => listSerials(db, query),
});

// ── Stock balances ──────────────────────────────────────────────────────────

a.get('/stores/:id/stock', {
  summary: 'Stock balances for a store',
  permission: 'inventory.store.view',
  params: idParam,
  handler: ({ params }) => svc.listStockBalances(db, params.id),
});

// ── GRNs ───────────────────────────────────────────────────────────────────

a.get('/grns', {
  summary: 'List GRNs',
  permission: 'inventory.grn.view',
  query: z.object({ storeId: z.string().uuid().optional() }),
  handler: ({ query }) => svc.listGrns(db, query.storeId),
});

a.get('/grns/:id', {
  summary: 'GRN detail with lines',
  permission: 'inventory.grn.view',
  params: idParam,
  handler: ({ params }) => svc.getGrn(db, params.id),
});

a.post('/grns', {
  summary: 'Create a GRN (draft)',
  permission: 'inventory.grn.create',
  body: z.object({
    storeId: z.string().uuid(),
    supplierName: z.string().trim().min(2),
    lpoRef: z.string().trim().optional().nullable(),
    deliveryNote: z.string().trim().optional().nullable(),
    invoiceRef: z.string().trim().optional().nullable(),
    receivedOn: z.string().optional(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => svc.createGrn(db, body, ctx.user.id),
});

a.post('/grns/:id/lines', {
  summary: 'Add a line to a draft GRN',
  permission: 'inventory.grn.create',
  params: idParam,
  body: z.object({
    variantId: z.string().uuid(),
    quantity: z.number().positive(),
    unitCost: z.number().min(0),
    notes: z.string().trim().optional().nullable(),
    serialNos: serialNos.optional(),
  }),
  handler: ({ params, body }) => svc.addGrnLine(db, params.id, body),
});

a.patch('/grns/:id/lines/:lineId', {
  summary: 'Update a GRN line (draft only)',
  permission: 'inventory.grn.create',
  params: z.object({ id: z.string().uuid(), lineId: z.string().uuid() }),
  body: z.object({
    quantity: z.number().positive().optional(),
    unitCost: z.number().min(0).optional(),
    notes: z.string().trim().optional().nullable(),
    serialNos: serialNos.optional(),
  }),
  handler: ({ params, body }) => svc.updateGrnLine(db, params.lineId, body),
});

a.delete('/grns/:id/lines/:lineId', {
  summary: 'Remove a line from a draft GRN',
  permission: 'inventory.grn.create',
  params: z.object({ id: z.string().uuid(), lineId: z.string().uuid() }),
  handler: async ({ params }) => { await svc.removeGrnLine(db, params.lineId); },
});

// ── Requisitions ───────────────────────────────────────────────────────────

a.get('/requisitions', {
  summary: 'List requisitions',
  permission: 'inventory.requisition.view',
  query: z.object({ storeId: z.string().uuid().optional(), deptId: z.string().uuid().optional() }),
  handler: ({ query }) => svc.listRequisitions(db, query.storeId, query.deptId),
});

a.get('/requisitions/:id', {
  summary: 'Requisition detail with lines and issue notes',
  permission: 'inventory.requisition.view',
  params: idParam,
  handler: ({ params }) => svc.getRequisition(db, params.id),
});

a.post('/requisitions', {
  summary: 'Create a requisition (draft)',
  permission: 'inventory.requisition.create',
  body: z.object({
    storeId: z.string().uuid(),
    requestingDeptId: z.string().uuid().optional().nullable(),
    purpose: z.string().trim().optional().nullable(),
    requiredBy: z.string().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => svc.createRequisition(db, body, ctx.user.id),
});

a.post('/requisitions/:id/lines', {
  summary: 'Add a line to a draft requisition',
  permission: 'inventory.requisition.create',
  params: idParam,
  body: z.object({
    variantId: z.string().uuid(),
    qtyRequested: z.number().positive(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ params, body }) => svc.addRequisitionLine(db, params.id, body),
});

a.delete('/requisitions/:id/lines/:lineId', {
  summary: 'Remove a line from a draft requisition',
  permission: 'inventory.requisition.create',
  params: z.object({ id: z.string().uuid(), lineId: z.string().uuid() }),
  handler: async ({ params }) => { await svc.removeRequisitionLine(db, params.lineId); },
});

// ── Issue notes ─────────────────────────────────────────────────────────────

a.get('/issues/:id', {
  summary: 'Issue note detail',
  permission: 'inventory.requisition.view',
  params: idParam,
  handler: ({ params }) => svc.getIssue(db, params.id),
});

a.post('/requisitions/:id/issues', {
  summary: 'Create and immediately post an issue note against a requisition',
  permission: 'inventory.issue.create',
  params: idParam,
  body: z.object({
    lines: z.array(z.object({
      requisitionLineId: z.string().uuid(),
      variantId: z.string().uuid(),
      qtyIssued: z.number().positive(),
      serialNos: serialNos.optional(),
      capturedSerialNos: serialNos.optional(),
    })).min(1),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: async ({ ctx, params, body }) => {
    const issue = await svc.createIssue(db, params.id, body.lines, ctx.user.id);
    await db.transaction((trx) => svc.postIssue(trx, issue.id, ctx));
    return svc.getIssue(db, issue.id);
  },
});

// ── Store Transfers ────────────────────────────────────────────────────────

a.get('/transfers', {
  summary: 'List store transfers',
  permission: 'inventory.store.view',
  query: z.object({ storeId: z.string().uuid().optional() }),
  handler: ({ query }) => svc.listStoreTransfers(db, query.storeId),
});

a.get('/transfers/:id', {
  summary: 'Store transfer detail',
  permission: 'inventory.store.view',
  params: idParam,
  handler: ({ params }) => svc.getStoreTransfer(db, params.id),
});

a.post('/transfers', {
  summary: 'Create a store transfer (draft)',
  permission: 'inventory.transfer.create',
  body: z.object({
    fromStoreId: z.string().uuid(),
    toStoreId: z.string().uuid(),
    transferDate: z.string().optional(),
    reason: z.string().trim().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => svc.createStoreTransfer(db, body, ctx.user.id),
});

a.post('/transfers/:id/lines', {
  summary: 'Add a line to a draft transfer',
  permission: 'inventory.transfer.create',
  params: idParam,
  body: z.object({
    variantId: z.string().uuid(),
    quantity: z.number().positive(),
    serialNos: serialNos.optional(),
    capturedSerialNos: serialNos.optional(),
  }),
  handler: ({ params, body }) => svc.addStoreTransferLine(db, params.id, body),
});

a.delete('/transfers/:id/lines/:lineId', {
  summary: 'Remove a line from a draft transfer',
  permission: 'inventory.transfer.create',
  params: z.object({ id: z.string().uuid(), lineId: z.string().uuid() }),
  handler: async ({ params }) => { await svc.removeStoreTransferLine(db, params.lineId); },
});

a.post('/transfers/:id/post', {
  summary: 'Post a store transfer — requires a different user from the creator (SoD)',
  permission: 'inventory.transfer.approve',
  params: idParam,
  handler: ({ ctx, params }) => db.transaction((trx) => svc.postStoreTransfer(trx, params.id, ctx)),
});

// ── Stock-takes ────────────────────────────────────────────────────────────

a.get('/stocktakes', {
  summary: 'List stock-takes',
  permission: 'inventory.stocktake.view',
  query: z.object({ storeId: z.string().uuid().optional() }),
  handler: ({ query }) => svc.listStocktakes(db, query.storeId),
});

a.get('/stocktakes/:id', {
  summary: 'Stock-take detail with lines',
  permission: 'inventory.stocktake.view',
  params: idParam,
  handler: ({ params }) => svc.getStocktake(db, params.id),
});

a.post('/stocktakes', {
  summary: 'Open a new stock-take (snapshots current balances)',
  permission: 'inventory.stocktake.create',
  body: z.object({
    storeId: z.string().uuid(),
    countDate: z.string().optional(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => svc.createStocktake(db, body, ctx.user.id),
});

a.patch('/stocktakes/:id/lines/:lineId', {
  summary: 'Update counted quantity on a stock-take line',
  permission: 'inventory.stocktake.create',
  params: z.object({ id: z.string().uuid(), lineId: z.string().uuid() }),
  body: z.object({
    countedQty: z.number().min(0),
    notes: z.string().trim().optional().nullable(),
    /** Serial-tracked items: the units missing (shortfall) or found (surplus). */
    serialNos: serialNos.optional(),
  }),
  handler: ({ params, body }) => svc.updateStocktakeLine(db, params.lineId, body.countedQty, body.notes, body.serialNos),
});

// ── Datasets (powers the list pages and exports) ───────────────────────────

registerDataset({
  key: 'inventory_requisitions',
  label: 'Stock Requisitions',
  module: 'inventory',
  from: `inventory.requisition r
    JOIN inventory.store s ON s.id = r.store_id
    LEFT JOIN core.org_unit d ON d.id = r.requesting_dept_id`,
  viewPermission: 'inventory.requisition.view',
  pk: 'r.id',
  link: '/registers/inventory/requisitions/{id}',
  searchColumns: ['r.doc_no', 'r.purpose', 'd.name'],
  columns: [
    { key: 'doc_no',      label: 'REQ No.',        type: 'text', sql: "COALESCE(r.doc_no,'DRAFT')" },
    { key: 'store',       label: 'Store',           type: 'text', sql: 's.name' },
    { key: 'department',  label: 'Department',      type: 'text', sql: "COALESCE(d.name,'—')" },
    { key: 'purpose',     label: 'Purpose',         type: 'text', sql: "COALESCE(r.purpose,'—')" },
    { key: 'required_by', label: 'Required by',     type: 'date', sql: 'r.required_by' },
    { key: 'state',       label: 'State',           type: 'text', sql: 'r.state' },
  ],
  defaultColumns: ['doc_no', 'store', 'department', 'required_by', 'state'],
  scope: (qb, ctx) => {
    const s = scopeFor(ctx.user, 'inventory.requisition.view');
    if (s.countyWide) return;
    if (s.departmentIds.length) {
      qb.whereRaw(
        `r.requesting_dept_id IN (WITH RECURSIVE d AS (SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[]) UNION ALL SELECT c.id FROM core.org_unit c JOIN d ON d.id = c.parent_id) SELECT id FROM d)`,
        [s.departmentIds],
      );
    } else {
      qb.whereRaw('1=0');
    }
  },
});

registerDataset({
  key: 'inventory_grns',
  label: 'Goods Received Notes',
  module: 'inventory',
  from: `inventory.grn g
    JOIN inventory.store s ON s.id = g.store_id`,
  viewPermission: 'inventory.grn.view',
  pk: 'g.id',
  link: '/registers/inventory/grn/{id}',
  searchColumns: ['g.doc_no', 'g.supplier_name', 'g.lpo_ref', 'g.delivery_note'],
  columns: [
    { key: 'doc_no',         label: 'GRN No.',          type: 'text',  sql: "COALESCE(g.doc_no,'DRAFT')" },
    { key: 'store',          label: 'Store',             type: 'text',  sql: 's.name' },
    { key: 'supplier',       label: 'Supplier',          type: 'text',  sql: 'g.supplier_name' },
    { key: 'received_on',    label: 'Date received',     type: 'date',  sql: 'g.received_on' },
    { key: 'lpo_ref',        label: 'LPO ref',           type: 'text',  sql: "COALESCE(g.lpo_ref,'—')" },
    { key: 'state',          label: 'State',             type: 'text',  sql: 'g.state' },
  ],
  defaultColumns: ['doc_no', 'store', 'supplier', 'received_on', 'state'],
  scope: (qb, ctx) => {
    const s = scopeFor(ctx.user, 'inventory.grn.view');
    if (s.countyWide) return;
    if (s.departmentIds.length) {
      qb.whereRaw(
        `s.department_id IN (WITH RECURSIVE d AS (SELECT id FROM core.org_unit WHERE id = ANY(?::uuid[]) UNION ALL SELECT c.id FROM core.org_unit c JOIN d ON d.id = c.parent_id) SELECT id FROM d)`,
        [s.departmentIds],
      );
    } else {
      qb.whereRaw('1=0');
    }
  },
});

registerDataset({
  key: 'inventory_items',
  label: 'Stock items',
  module: 'inventory',
  from: `inventory.item i
    JOIN inventory.item_category c ON c.id = i.category_id`,
  viewPermission: 'inventory.item.view',
  pk: 'i.id',
  link: '/registers/inventory/items/{id}',
  searchColumns: ['i.code', 'i.name'],
  columns: [
    { key: 'code',          label: 'Item code',       type: 'text',  sql: 'i.code' },
    { key: 'name',          label: 'Item name',        type: 'text',  sql: 'i.name' },
    { key: 'category',      label: 'Category',         type: 'text',  sql: 'c.name' },
    { key: 'unit_of_measure', label: 'Unit',           type: 'text',  sql: 'i.unit_of_measure' },
    { key: 'active',        label: 'Active',           type: 'boolean', sql: 'i.active' },
  ],
  defaultColumns: ['code', 'name', 'category', 'unit_of_measure'],
});

registerDataset({
  key: 'inventory_stock',
  label: 'Stock balances',
  module: 'inventory',
  from: `inventory.stock_balance sb
    JOIN inventory.item_variant v ON v.id = sb.variant_id
    JOIN inventory.item i ON i.id = v.item_id
    JOIN inventory.item_category c ON c.id = i.category_id
    JOIN inventory.store s ON s.id = sb.store_id`,
  viewPermission: 'inventory.store.view',
  pk: 'sb.id',
  searchColumns: ['i.name', 'v.name', 'i.code'],
  columns: [
    { key: 'store',         label: 'Store',            type: 'text',  sql: 's.name' },
    { key: 'category',      label: 'Category',         type: 'text',  sql: 'c.name' },
    { key: 'item',          label: 'Item',             type: 'text',  sql: 'i.name' },
    { key: 'variant',       label: 'Variant',          type: 'text',  sql: 'v.name' },
    { key: 'unit',          label: 'Unit',             type: 'text',  sql: 'i.unit_of_measure' },
    { key: 'quantity',      label: 'Quantity',         type: 'number', sql: 'sb.quantity' },
    { key: 'unit_cost',     label: 'Unit cost (KES)',  type: 'money', sql: 'sb.unit_cost' },
    { key: 'total_value',   label: 'Total value (KES)', type: 'money', sql: 'sb.total_value' },
  ],
  defaultColumns: ['store', 'category', 'item', 'variant', 'quantity', 'unit_cost', 'total_value'],
});
