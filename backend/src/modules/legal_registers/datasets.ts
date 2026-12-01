import { registerDataset, deptScope } from '../reporting/datasets.js';

/** Reporting datasets for the legal registers module. */
export function registerLegalDatasets(): void {

  // ── Guarantees ─────────────────────────────────────────────────────────────
  registerDataset({
    key: 'guarantees',
    label: 'Guarantees register',
    module: 'legal_registers',
    description: 'Guarantees and indemnities with beneficiaries, amounts and expiry status',
    from: `legal.guarantee g
      LEFT JOIN core.org_unit d ON d.id = g.owner_unit_id`,
    viewPermission: 'registers.legal.view',
    pk: 'g.id',
    searchColumns: ['description', 'beneficiary_name', 'guarantee_ref'],
    columns: [
      { key: 'guarantee_ref',   label: 'Ref.',               type: 'text',   sql: 'g.guarantee_ref',                            width: 18 },
      { key: 'description',     label: 'Description',        type: 'text',   sql: 'g.description',                              width: 34 },
      { key: 'beneficiary_name',label: 'Beneficiary',        type: 'text',   sql: 'g.beneficiary_name',                         width: 28 },
      { key: 'department',      label: 'Department',         type: 'text',   sql: 'd.name',                                     width: 26 },
      { key: 'amount',          label: 'Amount (KES)',        type: 'money',  sql: 'g.amount',                                   width: 16 },
      { key: 'current_amount',  label: 'Current amount (KES)',type: 'money',  sql: 'g.current_amount',                           width: 18 },
      { key: 'rate_pct',        label: 'Interest rate (%)',  type: 'number', sql: 'g.rate_pct',                                 width: 14 },
      { key: 'start_date',      label: 'Start date',         type: 'date',   sql: 'g.start_date',                               width: 12 },
      { key: 'expiry_date',     label: 'Expiry date',        type: 'date',   sql: 'g.expiry_date',                              width: 12 },
      { key: 'days_to_expiry',  label: 'Days to expiry',     type: 'number', sql: 'g.expiry_date - CURRENT_DATE',               width: 14 },
      { key: 'state',           label: 'State',              type: 'enum',   sql: 'g.state',
        enumValues: ['active','expired','called','cancelled'],                                                                   width: 12 },
    ],
    defaultColumns: ['guarantee_ref', 'description', 'beneficiary_name', 'amount', 'start_date', 'expiry_date', 'days_to_expiry', 'state'],
    defaultSort: [{ field: 'expiry_date', dir: 'asc' }],
    dateFields: ['start_date', 'expiry_date'],
    scope: deptScope('g.owner_unit_id', 'registers.legal.view'),
  });

  // ── Litigation register ────────────────────────────────────────────────────
  registerDataset({
    key: 'litigation',
    label: 'Litigation register',
    module: 'legal_registers',
    description: 'Court cases with claim amounts, hearing dates and legal costs',
    from: `legal.litigation l
      LEFT JOIN core.org_unit d ON d.id = l.owner_unit_id`,
    viewPermission: 'registers.legal.view',
    pk: 'l.id',
    searchColumns: ['case_ref', 'description', 'plaintiff', 'defendant'],
    columns: [
      { key: 'case_ref',          label: 'Case ref.',          type: 'text',   sql: 'l.case_ref',              width: 22 },
      { key: 'description',       label: 'Description',        type: 'text',   sql: 'l.description',           width: 34 },
      { key: 'plaintiff',         label: 'Plaintiff',          type: 'text',   sql: 'l.plaintiff',             width: 26 },
      { key: 'defendant',         label: 'Defendant',          type: 'text',   sql: 'l.defendant',             width: 26 },
      { key: 'department',        label: 'Department',         type: 'text',   sql: 'd.name',                  width: 26 },
      { key: 'claim_amount',      label: 'Claim amount (KES)',  type: 'money',  sql: 'l.claim_amount',          width: 18 },
      { key: 'legal_costs',       label: 'Legal costs (KES)',  type: 'money',  sql: 'l.legal_costs_to_date',   width: 18 },
      { key: 'next_hearing_date', label: 'Next hearing',       type: 'date',   sql: 'l.next_hearing_date',     width: 14 },
      { key: 'status',            label: 'Status',             type: 'enum',   sql: 'l.status',
        enumValues: ['active','settled','dismissed','won','lost','withdrawn'],                        width: 12 },
    ],
    defaultColumns: ['case_ref', 'plaintiff', 'claim_amount', 'legal_costs', 'next_hearing_date', 'status'],
    defaultSort: [{ field: 'next_hearing_date', dir: 'asc' }],
    dateFields: ['next_hearing_date'],
    scope: deptScope('l.owner_unit_id', 'registers.legal.view'),
  });

  // ── Litigation costs ───────────────────────────────────────────────────────
  registerDataset({
    key: 'litigation_costs',
    label: 'Litigation costs',
    module: 'legal_registers',
    description: 'Detailed legal costs by case',
    from: `legal.litigation_cost lc
      JOIN legal.litigation l ON l.id = lc.litigation_id
      LEFT JOIN core.org_unit d ON d.id = l.owner_unit_id`,
    viewPermission: 'registers.legal.view',
    pk: 'lc.id',
    searchColumns: ['case_ref', 'description'],
    columns: [
      { key: 'cost_date',   label: 'Cost date',   type: 'date',  sql: 'lc.cost_date',   width: 12 },
      { key: 'case_ref',    label: 'Case ref.',   type: 'text',  sql: 'l.case_ref',     width: 22 },
      { key: 'plaintiff',   label: 'Plaintiff',   type: 'text',  sql: 'l.plaintiff',    width: 26 },
      { key: 'department',  label: 'Department',  type: 'text',  sql: 'd.name',         width: 26 },
      { key: 'description', label: 'Description', type: 'text',  sql: 'lc.description', width: 32 },
      { key: 'amount',      label: 'Amount (KES)', type: 'money', sql: 'lc.amount',      width: 16 },
      { key: 'notes',       label: 'Notes',       type: 'text',  sql: 'lc.notes',       width: 28 },
    ],
    defaultColumns: ['cost_date', 'case_ref', 'plaintiff', 'description', 'amount'],
    defaultSort: [{ field: 'cost_date', dir: 'desc' }],
    dateFields: ['cost_date'],
    scope: deptScope('l.owner_unit_id', 'registers.legal.view'),
  });

  // ── Stock losses ───────────────────────────────────────────────────────────
  registerDataset({
    key: 'stock_losses',
    label: 'Stock loss register',
    module: 'legal_registers',
    description: 'Inventory losses by type (damage, theft, expiry, shortage) with values',
    from: `legal.stock_loss sl
      JOIN inventory.store s ON s.id = sl.store_id
      JOIN inventory.item_variant v ON v.id = sl.variant_id
      JOIN inventory.item i ON i.id = v.item_id
      LEFT JOIN core.org_unit d ON d.id = sl.owner_unit_id`,
    viewPermission: 'registers.legal.view',
    pk: 'sl.id',
    searchColumns: ['store_code', 'variant_code', 'item_name', 'police_ref'],
    columns: [
      { key: 'loss_date',    label: 'Loss date',       type: 'date',   sql: 'sl.loss_date',   width: 12 },
      { key: 'store_code',   label: 'Store code',      type: 'text',   sql: 's.code',         width: 16 },
      { key: 'store_name',   label: 'Store',           type: 'text',   sql: 's.name',         width: 24 },
      { key: 'department',   label: 'Department',      type: 'text',   sql: 'd.name',         width: 26 },
      { key: 'item_name',    label: 'Item',            type: 'text',   sql: 'i.name',         width: 28 },
      { key: 'variant_code', label: 'Variant code',    type: 'text',   sql: 'v.code',         width: 22 },
      { key: 'variant_name', label: 'Variant',         type: 'text',   sql: 'v.name',         width: 28 },
      { key: 'uom',          label: 'UoM',             type: 'text',   sql: 'i.unit_of_measure', width: 10 },
      { key: 'loss_type',    label: 'Loss type',       type: 'enum',   sql: 'sl.loss_type',
        enumValues: ['damage','expiry','theft','shortage','other'],                              width: 12 },
      { key: 'quantity',     label: 'Quantity',        type: 'number', sql: 'sl.quantity',    width: 12 },
      { key: 'unit_cost',    label: 'Unit cost (KES)', type: 'money',  sql: 'sl.unit_cost',   width: 16 },
      { key: 'loss_value',   label: 'Loss value (KES)',type: 'money',  sql: 'sl.loss_value',  width: 16 },
      { key: 'police_ref',   label: 'Police ref.',     type: 'text',   sql: 'sl.police_ref',  width: 16 },
      { key: 'state',        label: 'State',           type: 'enum',   sql: 'sl.state',
        enumValues: ['pending','approved','rejected'],                                           width: 12 },
    ],
    defaultColumns: ['loss_date', 'store_name', 'item_name', 'variant_name', 'loss_type', 'quantity', 'loss_value', 'state'],
    defaultSort: [{ field: 'loss_date', dir: 'desc' }],
    dateFields: ['loss_date'],
    scope: deptScope('sl.owner_unit_id', 'registers.legal.view'),
  });
}
