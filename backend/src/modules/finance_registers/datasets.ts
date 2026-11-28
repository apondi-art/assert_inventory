import { registerDataset, deptScope } from '../reporting/datasets.js';

/** Reporting datasets for the finance registers module. */
export function registerFinanceDatasets(): void {

  // ── Imprests ───────────────────────────────────────────────────────────────
  registerDataset({
    key: 'imprests',
    label: 'Imprest register',
    module: 'finance_registers',
    description: 'Staff cash advances with surrender status and aging',
    from: `finance.imprest im
      LEFT JOIN core.org_unit d ON d.id = im.owner_unit_id`,
    viewPermission: 'registers.financial.view',
    pk: 'im.id',
    searchColumns: ['staff_name', 'staff_no', 'purpose', 'warrant_no'],
    columns: [
      { key: 'staff_name',        label: 'Staff name',         type: 'text',    sql: 'im.staff_name',                                                   width: 26 },
      { key: 'staff_no',          label: 'Staff no.',          type: 'text',    sql: 'im.staff_no',                                                     width: 14 },
      { key: 'department',        label: 'Department',         type: 'text',    sql: 'd.name',                                                          width: 26 },
      { key: 'amount',            label: 'Amount (KES)',        type: 'money',   sql: 'im.amount',                                                       width: 16 },
      { key: 'purpose',           label: 'Purpose',            type: 'text',    sql: 'im.purpose',                                                      width: 32 },
      { key: 'issued_on',         label: 'Issued on',          type: 'date',    sql: 'im.issued_on',                                                    width: 12 },
      { key: 'due_by',            label: 'Due by',             type: 'date',    sql: 'im.due_by',                                                       width: 12 },
      { key: 'surrendered_amount',label: 'Surrendered (KES)',   type: 'money',   sql: 'im.surrendered_amount',                                           width: 18 },
      { key: 'cash_returned',     label: 'Cash returned (KES)',type: 'money',   sql: 'im.cash_returned',                                                width: 18 },
      { key: 'outstanding',       label: 'Outstanding (KES)',  type: 'money',   sql: 'im.amount - im.surrendered_amount - im.cash_returned',            width: 18 },
      { key: 'days_outstanding',  label: 'Days outstanding',   type: 'number',  sql: "GREATEST(0, CURRENT_DATE - im.due_by)",                           width: 16 },
      { key: 'warrant_no',        label: 'Warrant no.',        type: 'text',    sql: 'im.warrant_no',                                                   width: 16 },
      { key: 'currency',          label: 'Currency',           type: 'text',    sql: 'im.currency',                                                     width: 10 },
      { key: 'state',             label: 'State',              type: 'enum',    sql: 'im.state',
        enumValues: ['outstanding','partial','surrendered','overdue','cancelled'],                                                                        width: 14 },
    ],
    defaultColumns: ['staff_name', 'staff_no', 'department', 'amount', 'purpose', 'issued_on', 'due_by', 'outstanding', 'state'],
    defaultSort: [{ field: 'due_by', dir: 'asc' }],
    dateFields: ['issued_on', 'due_by'],
    scope: deptScope('im.owner_unit_id', 'registers.financial.view'),
  });

  // ── Payables ───────────────────────────────────────────────────────────────
  registerDataset({
    key: 'payables',
    label: 'Payables register',
    module: 'finance_registers',
    description: 'Supplier invoices with payment status and aging',
    from: `finance.payable p
      LEFT JOIN core.org_unit d ON d.id = p.owner_unit_id`,
    viewPermission: 'registers.financial.view',
    pk: 'p.id',
    searchColumns: ['supplier_name', 'invoice_ref'],
    columns: [
      { key: 'supplier_name', label: 'Supplier',           type: 'text',   sql: 'p.supplier_name',                   width: 28 },
      { key: 'invoice_ref',   label: 'Invoice ref.',       type: 'text',   sql: 'p.invoice_ref',                     width: 20 },
      { key: 'invoice_date',  label: 'Invoice date',       type: 'date',   sql: 'p.invoice_date',                    width: 12 },
      { key: 'due_date',      label: 'Due date',           type: 'date',   sql: 'p.due_date',                        width: 12 },
      { key: 'department',    label: 'Department',         type: 'text',   sql: 'd.name',                            width: 26 },
      { key: 'amount',        label: 'Amount (KES)',        type: 'money',  sql: 'p.amount',                          width: 16 },
      { key: 'amount_paid',   label: 'Paid (KES)',         type: 'money',  sql: 'p.amount_paid',                     width: 16 },
      { key: 'balance',       label: 'Balance (KES)',      type: 'money',  sql: 'p.amount - p.amount_paid',          width: 16 },
      { key: 'days_overdue',  label: 'Days overdue',       type: 'number', sql: "GREATEST(0, CURRENT_DATE - p.due_date)", width: 14 },
      { key: 'state',         label: 'State',              type: 'enum',   sql: 'p.state',
        enumValues: ['open','partial','paid','overdue','disputed','cancelled'],                       width: 12 },
    ],
    defaultColumns: ['supplier_name', 'invoice_ref', 'invoice_date', 'due_date', 'amount', 'amount_paid', 'balance', 'state'],
    defaultSort: [{ field: 'due_date', dir: 'asc' }],
    dateFields: ['invoice_date', 'due_date'],
    scope: deptScope('p.owner_unit_id', 'registers.financial.view'),
  });

  // ── Payable payments ───────────────────────────────────────────────────────
  registerDataset({
    key: 'payable_payments',
    label: 'Payables payment history',
    module: 'finance_registers',
    description: 'All payments made against supplier invoices',
    from: `finance.payable_payment pp
      JOIN finance.payable p ON p.id = pp.payable_id
      LEFT JOIN core.org_unit d ON d.id = p.owner_unit_id`,
    viewPermission: 'registers.financial.view',
    pk: 'pp.id',
    searchColumns: ['supplier_name', 'invoice_ref', 'payment_ref'],
    columns: [
      { key: 'payment_date',  label: 'Payment date',  type: 'date',  sql: 'pp.payment_date',  width: 12 },
      { key: 'supplier_name', label: 'Supplier',      type: 'text',  sql: 'p.supplier_name',  width: 28 },
      { key: 'invoice_ref',   label: 'Invoice ref.',  type: 'text',  sql: 'p.invoice_ref',    width: 20 },
      { key: 'department',    label: 'Department',    type: 'text',  sql: 'd.name',           width: 26 },
      { key: 'amount',        label: 'Amount (KES)',   type: 'money', sql: 'pp.amount',        width: 16 },
      { key: 'payment_ref',   label: 'Payment ref.',  type: 'text',  sql: 'pp.payment_ref',   width: 20 },
      { key: 'notes',         label: 'Notes',         type: 'text',  sql: 'pp.notes',         width: 28 },
    ],
    defaultColumns: ['payment_date', 'supplier_name', 'invoice_ref', 'amount', 'payment_ref'],
    defaultSort: [{ field: 'payment_date', dir: 'desc' }],
    dateFields: ['payment_date'],
    scope: deptScope('p.owner_unit_id', 'registers.financial.view'),
  });

  // ── Receivables ────────────────────────────────────────────────────────────
  registerDataset({
    key: 'receivables',
    label: 'Receivables register',
    module: 'finance_registers',
    description: 'Debtor invoices with collection status and aging',
    from: `finance.receivable r
      LEFT JOIN core.org_unit d ON d.id = r.owner_unit_id`,
    viewPermission: 'registers.financial.view',
    pk: 'r.id',
    searchColumns: ['debtor_name', 'invoice_ref'],
    columns: [
      { key: 'debtor_name',      label: 'Debtor',             type: 'text',   sql: 'r.debtor_name',                        width: 28 },
      { key: 'invoice_ref',      label: 'Invoice ref.',       type: 'text',   sql: 'r.invoice_ref',                        width: 20 },
      { key: 'invoice_date',     label: 'Invoice date',       type: 'date',   sql: 'r.invoice_date',                       width: 12 },
      { key: 'due_date',         label: 'Due date',           type: 'date',   sql: 'r.due_date',                           width: 12 },
      { key: 'department',       label: 'Department',         type: 'text',   sql: 'd.name',                               width: 26 },
      { key: 'amount',           label: 'Amount (KES)',        type: 'money',  sql: 'r.amount',                             width: 16 },
      { key: 'amount_received',  label: 'Received (KES)',     type: 'money',  sql: 'r.amount_received',                    width: 16 },
      { key: 'balance',          label: 'Balance (KES)',      type: 'money',  sql: 'r.amount - r.amount_received',         width: 16 },
      { key: 'days_overdue',     label: 'Days overdue',       type: 'number', sql: "GREATEST(0, CURRENT_DATE - r.due_date)", width: 14 },
      { key: 'state',            label: 'State',              type: 'enum',   sql: 'r.state',
        enumValues: ['open','partial','received','overdue','written_off','disputed','cancelled'],     width: 14 },
    ],
    defaultColumns: ['debtor_name', 'invoice_ref', 'invoice_date', 'due_date', 'amount', 'amount_received', 'balance', 'state'],
    defaultSort: [{ field: 'due_date', dir: 'asc' }],
    dateFields: ['invoice_date', 'due_date'],
    scope: deptScope('r.owner_unit_id', 'registers.financial.view'),
  });

  // ── Receivable receipts ────────────────────────────────────────────────────
  registerDataset({
    key: 'receivable_receipts',
    label: 'Receivables receipt history',
    module: 'finance_registers',
    description: 'All receipts collected against debtor invoices',
    from: `finance.receivable_receipt rr
      JOIN finance.receivable r ON r.id = rr.receivable_id
      LEFT JOIN core.org_unit d ON d.id = r.owner_unit_id`,
    viewPermission: 'registers.financial.view',
    pk: 'rr.id',
    searchColumns: ['debtor_name', 'invoice_ref', 'receipt_ref'],
    columns: [
      { key: 'receipt_date',  label: 'Receipt date',  type: 'date',  sql: 'rr.receipt_date',  width: 12 },
      { key: 'debtor_name',   label: 'Debtor',        type: 'text',  sql: 'r.debtor_name',    width: 28 },
      { key: 'invoice_ref',   label: 'Invoice ref.',  type: 'text',  sql: 'r.invoice_ref',    width: 20 },
      { key: 'department',    label: 'Department',    type: 'text',  sql: 'd.name',           width: 26 },
      { key: 'amount',        label: 'Amount (KES)',   type: 'money', sql: 'rr.amount',        width: 16 },
      { key: 'receipt_ref',   label: 'Receipt ref.',  type: 'text',  sql: 'rr.receipt_ref',   width: 20 },
      { key: 'notes',         label: 'Notes',         type: 'text',  sql: 'rr.notes',         width: 28 },
    ],
    defaultColumns: ['receipt_date', 'debtor_name', 'invoice_ref', 'amount', 'receipt_ref'],
    defaultSort: [{ field: 'receipt_date', dir: 'desc' }],
    dateFields: ['receipt_date'],
    scope: deptScope('r.owner_unit_id', 'registers.financial.view'),
  });
}
