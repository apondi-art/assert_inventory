import { registerDataset, deptScope, deptTreeScope } from '../reporting/datasets.js';
import { scopeFor } from '../iam/permissions.js';

/** Reporting datasets for the inventory module. */
export function registerInventoryDatasets(): void {

  // ── Item master ────────────────────────────────────────────────────────────
  registerDataset({
    key: 'inventory_items',
    label: 'Item master',
    module: 'inventory',
    description: 'All inventory items with categories and units of measure',
    from: `inventory.item i
      JOIN inventory.item_category c ON c.id = i.category_id`,
    viewPermission: 'inventory.item.view',
    pk: 'i.id',
    link: '/inventory/items/{id}',
    searchColumns: ['item_code', 'item_name', 'category_name'],
    columns: [
      { key: 'item_code',       label: 'Item code',         type: 'text',    sql: 'i.code',              width: 18 },
      { key: 'item_name',       label: 'Item name',         type: 'text',    sql: 'i.name',              width: 32 },
      { key: 'category_code',   label: 'Category code',     type: 'text',    sql: 'c.code',              width: 14 },
      { key: 'category_name',   label: 'Category',          type: 'text',    sql: 'c.name',              width: 24 },
      { key: 'unit_of_measure', label: 'Unit of measure',   type: 'text',    sql: 'i.unit_of_measure',   width: 12 },
      { key: 'description',     label: 'Description',       type: 'text',    sql: 'i.description',       width: 36 },
      { key: 'active',          label: 'Active',            type: 'boolean', sql: 'i.active',            width: 8  },
      { key: 'created_at',      label: 'Created',           type: 'datetime',sql: 'i.created_at',        width: 18 },
    ],
    defaultColumns: ['item_code', 'item_name', 'category_name', 'unit_of_measure', 'active'],
    defaultSort: [{ field: 'category_name', dir: 'asc' }, { field: 'item_name', dir: 'asc' }],
    dateFields: ['created_at'],
  });

  // ── Item variants ──────────────────────────────────────────────────────────
  registerDataset({
    key: 'item_variants',
    label: 'Item variants',
    module: 'inventory',
    description: 'All item variants (SKUs) with make, model, specification and capitalisation flags',
    from: `inventory.item_variant v
      JOIN inventory.item i ON i.id = v.item_id
      JOIN inventory.item_category c ON c.id = i.category_id`,
    viewPermission: 'inventory.item.view',
    pk: 'v.id',
    searchColumns: ['variant_code', 'variant_name', 'item_code', 'make', 'model'],
    columns: [
      { key: 'variant_code',             label: 'Variant code',              type: 'text',    sql: 'v.code',                      width: 22 },
      { key: 'variant_name',             label: 'Variant name',              type: 'text',    sql: 'v.name',                      width: 34 },
      { key: 'item_code',                label: 'Item code',                 type: 'text',    sql: 'i.code',                      width: 18 },
      { key: 'item_name',                label: 'Item name',                 type: 'text',    sql: 'i.name',                      width: 28 },
      { key: 'category_name',            label: 'Category',                  type: 'text',    sql: 'c.name',                      width: 20 },
      { key: 'make',                     label: 'Make',                      type: 'text',    sql: 'v.make',                      width: 16 },
      { key: 'model',                    label: 'Model',                     type: 'text',    sql: 'v.model',                     width: 16 },
      { key: 'specification',            label: 'Specification',             type: 'text',    sql: 'v.specification',             width: 28 },
      { key: 'reorder_level',            label: 'Reorder level',             type: 'number',  sql: 'v.reorder_level',             width: 12 },
      { key: 'capitalisation_flag',      label: 'Capitalise?',               type: 'boolean', sql: 'v.capitalisation_flag',       width: 10 },
      { key: 'capitalisation_threshold', label: 'Cap. threshold (KES)',      type: 'money',   sql: 'v.capitalisation_threshold',  width: 18 },
      { key: 'asset_class_code',         label: 'Asset class',               type: 'text',    sql: 'v.asset_class_code',          width: 10 },
      { key: 'active',                   label: 'Active',                    type: 'boolean', sql: 'v.active',                    width: 8  },
    ],
    defaultColumns: ['variant_code', 'variant_name', 'item_name', 'category_name', 'reorder_level', 'capitalisation_flag'],
    defaultSort: [{ field: 'item_name', dir: 'asc' }, { field: 'variant_name', dir: 'asc' }],
    dateFields: [],
  });

  // ── Store directory ────────────────────────────────────────────────────────
  registerDataset({
    key: 'stores',
    label: 'Store directory',
    module: 'inventory',
    description: 'All stores with type, department and location',
    from: `inventory.store s
      LEFT JOIN core.org_unit d ON d.id = s.department_id
      LEFT JOIN iam.users k ON k.id = s.keeper_id`,
    viewPermission: 'inventory.store.view',
    pk: 's.id',
    searchColumns: ['store_code', 'store_name', 'location'],
    columns: [
      { key: 'store_code',    label: 'Store code',   type: 'text',  sql: 's.code',       width: 16 },
      { key: 'store_name',    label: 'Store name',   type: 'text',  sql: 's.name',       width: 30 },
      { key: 'store_type',    label: 'Type',         type: 'enum',  sql: 's.store_type', enumValues: ['main', 'departmental'], width: 14 },
      { key: 'department',    label: 'Department',   type: 'text',  sql: 'd.name',       width: 28 },
      { key: 'location',      label: 'Location',     type: 'text',  sql: 's.location',   width: 24 },
      { key: 'keeper',        label: 'Storekeeper',  type: 'text',  sql: 'k.full_name',  width: 24 },
      { key: 'active',        label: 'Active',       type: 'boolean', sql: 's.active',   width: 8  },
    ],
    defaultColumns: ['store_code', 'store_name', 'store_type', 'department', 'location', 'keeper'],
    defaultSort: [{ field: 'store_type', dir: 'asc' }, { field: 'store_name', dir: 'asc' }],
    scope: deptScope('s.department_id', 'inventory.store.view'),
  });

  // ── Stock balances ─────────────────────────────────────────────────────────
  registerDataset({
    key: 'stock_balances',
    label: 'Stock balances',
    module: 'inventory',
    description: 'Current stock levels by variant and store with valuation',
    from: `inventory.stock_balance sb
      JOIN inventory.item_variant v ON v.id = sb.variant_id
      JOIN inventory.item i ON i.id = v.item_id
      JOIN inventory.item_category cat ON cat.id = i.category_id
      JOIN inventory.store s ON s.id = sb.store_id
      LEFT JOIN core.org_unit d ON d.id = s.department_id`,
    viewPermission: 'inventory.store.view',
    pk: 'sb.id',
    searchColumns: ['variant_code', 'variant_name', 'item_code', 'store_code'],
    columns: [
      { key: 'store_code',    label: 'Store code',       type: 'text',   sql: 's.code',         width: 16 },
      { key: 'store_name',    label: 'Store',            type: 'text',   sql: 's.name',         width: 26 },
      { key: 'department',    label: 'Department',       type: 'text',   sql: 'd.name',         width: 24 },
      { key: 'item_code',     label: 'Item code',        type: 'text',   sql: 'i.code',         width: 18 },
      { key: 'item_name',     label: 'Item',             type: 'text',   sql: 'i.name',         width: 28 },
      { key: 'variant_code',  label: 'Variant code',     type: 'text',   sql: 'v.code',         width: 22 },
      { key: 'variant_name',  label: 'Variant',          type: 'text',   sql: 'v.name',         width: 30 },
      { key: 'category',      label: 'Category',         type: 'text',   sql: 'cat.name',       width: 20 },
      { key: 'uom',           label: 'UoM',              type: 'text',   sql: 'i.unit_of_measure', width: 10 },
      { key: 'quantity',      label: 'Quantity',         type: 'number', sql: 'sb.quantity',    width: 12 },
      { key: 'unit_cost',     label: 'Unit cost (KES)',  type: 'money',  sql: 'sb.unit_cost',   width: 16 },
      { key: 'total_value',   label: 'Total value (KES)',type: 'money',  sql: 'sb.total_value', width: 18 },
      { key: 'reorder_level', label: 'Reorder level',   type: 'number', sql: 'v.reorder_level',width: 12 },
      { key: 'updated_at',    label: 'Last updated',     type: 'datetime',sql: 'sb.updated_at', width: 18 },
    ],
    defaultColumns: ['store_name', 'item_name', 'variant_name', 'uom', 'quantity', 'unit_cost', 'total_value'],
    defaultSort: [{ field: 'store_name', dir: 'asc' }, { field: 'item_name', dir: 'asc' }],
    dateFields: ['updated_at'],
    scope: (qb, ctx) => {
      const s = scopeFor(ctx.user, 'inventory.store.view');
      if (s.countyWide) return;
      if (s.departmentIds.length) qb.whereIn('s.department_id', s.departmentIds);
      else if (s.storeIds?.length) qb.whereIn('sb.store_id', s.storeIds);
      else qb.whereRaw('false');
    },
  });

  // ── GRN history ───────────────────────────────────────────────────────────
  registerDataset({
    key: 'grn_history',
    label: 'GRN history',
    module: 'inventory',
    description: 'Goods Received Notes with line detail — quantities received by store and supplier',
    from: `inventory.grn g
      JOIN inventory.grn_line gl ON gl.grn_id = g.id
      JOIN inventory.item_variant v ON v.id = gl.variant_id
      JOIN inventory.item i ON i.id = v.item_id
      JOIN inventory.store s ON s.id = g.store_id
      LEFT JOIN core.org_unit d ON d.id = s.department_id
      LEFT JOIN core.code_value sup ON sup.id = g.supplier_id`,
    viewPermission: 'inventory.grn.view',
    pk: 'gl.id',
    searchColumns: ['doc_no', 'item_name', 'variant_code', 'store_code'],
    columns: [
      { key: 'doc_no',         label: 'GRN no.',          type: 'text',    sql: 'g.doc_no',        width: 18 },
      { key: 'grn_date',       label: 'Date',             type: 'date',    sql: 'g.grn_date',      width: 12 },
      { key: 'store_code',     label: 'Store code',       type: 'text',    sql: 's.code',          width: 16 },
      { key: 'store_name',     label: 'Store',            type: 'text',    sql: 's.name',          width: 24 },
      { key: 'department',     label: 'Department',       type: 'text',    sql: 'd.name',          width: 24 },
      { key: 'supplier',       label: 'Supplier',         type: 'text',    sql: 'sup.name',        width: 28 },
      { key: 'item_code',      label: 'Item code',        type: 'text',    sql: 'i.code',          width: 18 },
      { key: 'item_name',      label: 'Item',             type: 'text',    sql: 'i.name',          width: 28 },
      { key: 'variant_code',   label: 'Variant code',     type: 'text',    sql: 'v.code',          width: 22 },
      { key: 'uom',            label: 'UoM',              type: 'text',    sql: 'i.unit_of_measure',width: 10 },
      { key: 'qty_received',   label: 'Qty received',     type: 'number',  sql: 'gl.qty_received', width: 12 },
      { key: 'unit_cost',      label: 'Unit cost (KES)',  type: 'money',   sql: 'gl.unit_cost',    width: 16 },
      { key: 'line_value',     label: 'Line value (KES)', type: 'money',   sql: 'gl.line_value',   width: 16 },
      { key: 'grn_state',      label: 'State',            type: 'enum',    sql: 'g.state',
        enumValues: ['draft','submitted','in_approval','approved','posted','cancelled'],              width: 12 },
    ],
    defaultColumns: ['doc_no', 'grn_date', 'store_name', 'supplier', 'item_name', 'variant_code', 'qty_received', 'unit_cost', 'line_value'],
    defaultSort: [{ field: 'grn_date', dir: 'desc' }],
    dateFields: ['grn_date'],
    scope: (qb, ctx) => {
      const s = scopeFor(ctx.user, 'inventory.grn.view');
      if (s.countyWide) return;
      if (s.departmentIds.length) qb.whereIn('s.department_id', s.departmentIds);
      else if (s.storeIds?.length) qb.whereIn('g.store_id', s.storeIds);
      else qb.whereRaw('false');
    },
  });

  // ── Requisitions ───────────────────────────────────────────────────────────
  registerDataset({
    key: 'requisitions',
    label: 'Requisitions',
    module: 'inventory',
    description: 'Stock requisition requests with approval status and line detail',
    from: `inventory.requisition r
      JOIN inventory.requisition_line rl ON rl.requisition_id = r.id
      JOIN inventory.item_variant v ON v.id = rl.variant_id
      JOIN inventory.item i ON i.id = v.item_id
      JOIN inventory.store s ON s.id = r.store_id
      LEFT JOIN core.org_unit d ON d.id = r.requesting_dept_id
      LEFT JOIN iam.users u ON u.id = r.created_by`,
    viewPermission: 'inventory.requisition.view',
    pk: 'rl.id',
    searchColumns: ['doc_no', 'item_name', 'variant_code'],
    columns: [
      { key: 'doc_no',         label: 'Req. no.',         type: 'text',    sql: 'r.doc_no',              width: 18 },
      { key: 'req_date',       label: 'Date',             type: 'date',    sql: 'r.created_at::date',    width: 12 },
      { key: 'store_name',     label: 'Store',            type: 'text',    sql: 's.name',                width: 24 },
      { key: 'dept_name',      label: 'Requesting dept',  type: 'text',    sql: 'd.name',                width: 26 },
      { key: 'requested_by',   label: 'Requested by',     type: 'text',    sql: 'u.full_name',           width: 22 },
      { key: 'item_code',      label: 'Item code',        type: 'text',    sql: 'i.code',                width: 18 },
      { key: 'item_name',      label: 'Item',             type: 'text',    sql: 'i.name',                width: 28 },
      { key: 'variant_name',   label: 'Variant',          type: 'text',    sql: 'v.name',                width: 28 },
      { key: 'uom',            label: 'UoM',              type: 'text',    sql: 'i.unit_of_measure',     width: 10 },
      { key: 'qty_requested',  label: 'Qty requested',    type: 'number',  sql: 'rl.qty_requested',      width: 14 },
      { key: 'qty_issued',     label: 'Qty issued',       type: 'number',  sql: 'rl.qty_issued',         width: 12 },
      { key: 'purpose',        label: 'Purpose',          type: 'text',    sql: 'r.purpose',             width: 30 },
      { key: 'state',          label: 'State',            type: 'enum',    sql: 'r.state',
        enumValues: ['draft','submitted','in_approval','approved','issued','partially_issued','cancelled'], width: 16 },
    ],
    defaultColumns: ['doc_no', 'req_date', 'dept_name', 'item_name', 'variant_name', 'qty_requested', 'qty_issued', 'state'],
    defaultSort: [{ field: 'req_date', dir: 'desc' }],
    dateFields: ['req_date'],
    scope: deptScope('r.requesting_dept_id', 'inventory.requisition.view'),
  });

  // ── Stock transfer orders ──────────────────────────────────────────────────
  registerDataset({
    key: 'stock_transfers',
    label: 'Stock transfer orders',
    module: 'inventory',
    description: 'Inter-store stock transfers with line detail',
    from: `inventory.sto t
      JOIN inventory.sto_line tl ON tl.sto_id = t.id
      JOIN inventory.item_variant v ON v.id = tl.variant_id
      JOIN inventory.item i ON i.id = v.item_id
      JOIN inventory.store fs ON fs.id = t.from_store_id
      JOIN inventory.store ts ON ts.id = t.to_store_id`,
    viewPermission: 'inventory.transfer.create',
    pk: 'tl.id',
    searchColumns: ['doc_no', 'item_name', 'variant_code'],
    columns: [
      { key: 'doc_no',       label: 'Transfer no.',     type: 'text',   sql: 't.doc_no',          width: 18 },
      { key: 'transfer_date',label: 'Date',             type: 'date',   sql: 't.transfer_date',   width: 12 },
      { key: 'from_store',   label: 'From store',       type: 'text',   sql: 'fs.name',           width: 24 },
      { key: 'to_store',     label: 'To store',         type: 'text',   sql: 'ts.name',           width: 24 },
      { key: 'item_code',    label: 'Item code',        type: 'text',   sql: 'i.code',            width: 18 },
      { key: 'item_name',    label: 'Item',             type: 'text',   sql: 'i.name',            width: 28 },
      { key: 'variant_name', label: 'Variant',          type: 'text',   sql: 'v.name',            width: 28 },
      { key: 'uom',          label: 'UoM',              type: 'text',   sql: 'i.unit_of_measure', width: 10 },
      { key: 'qty',          label: 'Qty transferred',  type: 'number', sql: 'tl.quantity',       width: 14 },
      { key: 'reason',       label: 'Reason',           type: 'text',   sql: 't.reason',          width: 28 },
      { key: 'state',        label: 'State',            type: 'enum',   sql: 't.state',
        enumValues: ['draft','submitted','approved','posted','cancelled'],                           width: 12 },
    ],
    defaultColumns: ['doc_no', 'transfer_date', 'from_store', 'to_store', 'item_name', 'variant_name', 'qty', 'state'],
    defaultSort: [{ field: 'transfer_date', dir: 'desc' }],
    dateFields: ['transfer_date'],
  });

  // ── Physical stock take ────────────────────────────────────────────────────
  registerDataset({
    key: 'stock_takes',
    label: 'Physical stock takes',
    module: 'inventory',
    description: 'Stock count results with variance analysis',
    from: `inventory.stk st
      JOIN inventory.stk_line sl ON sl.stk_id = st.id
      JOIN inventory.item_variant v ON v.id = sl.variant_id
      JOIN inventory.item i ON i.id = v.item_id
      JOIN inventory.store s ON s.id = st.store_id
      LEFT JOIN core.org_unit d ON d.id = s.department_id`,
    viewPermission: 'inventory.stocktake.view',
    pk: 'sl.id',
    searchColumns: ['doc_no', 'item_name', 'variant_code', 'store_code'],
    columns: [
      { key: 'doc_no',       label: 'Stock take no.',   type: 'text',   sql: 'st.doc_no',          width: 18 },
      { key: 'count_date',   label: 'Count date',       type: 'date',   sql: 'st.count_date',      width: 12 },
      { key: 'store_code',   label: 'Store code',       type: 'text',   sql: 's.code',             width: 16 },
      { key: 'store_name',   label: 'Store',            type: 'text',   sql: 's.name',             width: 24 },
      { key: 'department',   label: 'Department',       type: 'text',   sql: 'd.name',             width: 24 },
      { key: 'item_code',    label: 'Item code',        type: 'text',   sql: 'i.code',             width: 18 },
      { key: 'item_name',    label: 'Item',             type: 'text',   sql: 'i.name',             width: 28 },
      { key: 'variant_name', label: 'Variant',          type: 'text',   sql: 'v.name',             width: 28 },
      { key: 'uom',          label: 'UoM',              type: 'text',   sql: 'i.unit_of_measure',  width: 10 },
      { key: 'system_qty',   label: 'System qty',       type: 'number', sql: 'sl.system_qty',      width: 12 },
      { key: 'counted_qty',  label: 'Counted qty',      type: 'number', sql: 'sl.counted_qty',     width: 12 },
      { key: 'variance',     label: 'Variance',         type: 'number', sql: 'sl.counted_qty - sl.system_qty', width: 12 },
      { key: 'unit_cost',    label: 'Unit cost (KES)',  type: 'money',  sql: 'sl.unit_cost',       width: 16 },
      { key: 'variance_value',label:'Variance value (KES)',type:'money',sql: '(sl.counted_qty - sl.system_qty) * sl.unit_cost', width: 18 },
      { key: 'state',        label: 'State',            type: 'enum',   sql: 'st.state',
        enumValues: ['open','counting','submitted','approved','posted','cancelled'],                  width: 12 },
    ],
    defaultColumns: ['doc_no', 'count_date', 'store_name', 'item_name', 'variant_name', 'system_qty', 'counted_qty', 'variance', 'variance_value'],
    defaultSort: [{ field: 'count_date', dir: 'desc' }],
    dateFields: ['count_date'],
    scope: (qb, ctx) => {
      const s = scopeFor(ctx.user, 'inventory.stocktake.view');
      if (s.countyWide) return;
      if (s.departmentIds.length) qb.whereIn('s.department_id', s.departmentIds);
      else if (s.storeIds?.length) qb.whereIn('st.store_id', s.storeIds);
      else qb.whereRaw('false');
    },
  });
}
