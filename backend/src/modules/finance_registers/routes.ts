import { z } from 'zod';
import { api } from '../../platform/http.js';
import { db } from '../../platform/db.js';
import { idParam } from '../../platform/schemas.js';
import * as svc from './finance.service.js';
import { registerDataset, deptScope } from '../reporting/datasets.js';
import { audit } from '../audit/audit.service.js';
import type { Ctx } from '../../platform/context.js';
import type { Db } from '../../platform/db.js';

/** Run a register write and its audit event in one transaction, so a change is never recorded without its audit trail. */
async function audited<T>(
  ctx: Ctx, objectType: string, action: 'create' | 'update', objectId: string | null, after: unknown, fn: (trx: Db) => Promise<T>,
): Promise<T> {
  return db.transaction(async (trx) => {
    const out = await fn(trx);
    const id = objectId ?? (out as { id?: string } | undefined)?.id ?? null;
    await audit(trx, ctx, { action, objectType, objectId: id ?? undefined, after });
    return out;
  });
}

const a = api('/finance');
export const financeRouter = a.router;

// ── Imprest ────────────────────────────────────────────────────────────────

a.get('/imprest', {
  summary: 'List imprests',
  permission: 'registers.financial.view',
  query: z.object({ staffId: z.string().uuid().optional(), state: z.string().optional() }),
  handler: ({ ctx, query }) => svc.listImprests(db, ctx, query),
});

a.get('/imprest/:id', {
  summary: 'Imprest detail',
  permission: 'registers.financial.view',
  params: idParam,
  handler: ({ ctx, params }) => svc.getImprest(db, ctx, params.id),
});

a.post('/imprest', {
  summary: 'Create imprest',
  permission: 'registers.financial.create',
  body: z.object({
    staffId: z.string().uuid(),
    staffName: z.string().trim().min(2),
    staffNo: z.string().trim().optional().nullable(),
    amount: z.number().positive(),
    purpose: z.string().trim().min(2),
    issuedOn: z.string().optional(),
    dueBy: z.string(),
    ownerUnitId: z.string().uuid().optional().nullable(),
    warrantNo: z.string().trim().optional().nullable(),
    currency: z.string().trim().optional(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => audited(ctx, 'imprest', 'create', null, body, (trx) => svc.createImprest(trx, body, ctx.user.id)),
});

a.post('/imprest/:id/surrender', {
  summary: 'Record imprest surrender',
  permission: 'registers.financial.create',
  params: idParam,
  body: z.object({
    surrenderedAmount: z.number().min(0),
    cashReturned: z.number().min(0),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => svc.recordSurrender(db, params.id, body, ctx),
});

// ── Payables ───────────────────────────────────────────────────────────────

a.get('/payables', {
  summary: 'List payables',
  permission: 'registers.financial.view',
  handler: ({ ctx }) => svc.listPayables(db, ctx),
});

a.get('/payables/:id', {
  summary: 'Payable detail',
  permission: 'registers.financial.view',
  params: idParam,
  handler: ({ ctx, params }) => svc.getPayable(db, ctx, params.id),
});

a.post('/payables', {
  summary: 'Create payable',
  permission: 'registers.financial.create',
  body: z.object({
    supplierName: z.string().trim().min(2),
    invoiceRef: z.string().trim().optional().nullable(),
    invoiceDate: z.string().optional().nullable(),
    dueDate: z.string().optional().nullable(),
    amount: z.number().positive(),
    ownerUnitId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => audited(ctx, 'payable', 'create', null, body, (trx) => svc.createPayable(trx, body, ctx.user.id)),
});

a.post('/payables/:id/payments', {
  summary: 'Record payment against payable',
  permission: 'registers.financial.create',
  params: idParam,
  body: z.object({
    amount: z.number().positive(),
    paymentDate: z.string().optional(),
    paymentRef: z.string().trim().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => svc.recordPayment(db, params.id, body, ctx),
});

// ── Receivables ────────────────────────────────────────────────────────────

a.get('/receivables', {
  summary: 'List receivables',
  permission: 'registers.financial.view',
  handler: ({ ctx }) => svc.listReceivables(db, ctx),
});

a.get('/receivables/:id', {
  summary: 'Receivable detail',
  permission: 'registers.financial.view',
  params: idParam,
  handler: ({ ctx, params }) => svc.getReceivable(db, ctx, params.id),
});

a.post('/receivables', {
  summary: 'Create receivable',
  permission: 'registers.financial.create',
  body: z.object({
    debtorName: z.string().trim().min(2),
    invoiceRef: z.string().trim().optional().nullable(),
    invoiceDate: z.string().optional().nullable(),
    dueDate: z.string().optional().nullable(),
    amount: z.number().positive(),
    ownerUnitId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => audited(ctx, 'receivable', 'create', null, body, (trx) => svc.createReceivable(trx, body, ctx.user.id)),
});

a.post('/receivables/:id/receipts', {
  summary: 'Record receipt against receivable',
  permission: 'registers.financial.create',
  params: idParam,
  body: z.object({
    amount: z.number().positive(),
    receiptDate: z.string().optional(),
    receiptRef: z.string().trim().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => svc.recordReceipt(db, params.id, body, ctx),
});

// ── Cash Floats ────────────────────────────────────────────────────────────

a.get('/cash-floats', {
  summary: 'List cash floats',
  permission: 'registers.financial.view',
  handler: ({ ctx }) => svc.listFloats(db, ctx),
});

a.get('/cash-floats/:id', {
  summary: 'Cash float detail',
  permission: 'registers.financial.view',
  params: idParam,
  handler: ({ ctx, params }) => svc.getFloat(db, ctx, params.id),
});

a.post('/cash-floats', {
  summary: 'Create cash float',
  permission: 'registers.financial.create',
  body: z.object({
    floatName: z.string().trim().min(2),
    floatAmount: z.number().positive(),
    custodianId: z.string().uuid().optional().nullable(),
    custodianName: z.string().trim().optional().nullable(),
    ownerUnitId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => audited(ctx, 'cash_float', 'create', null, body, (trx) => svc.createFloat(trx, body, ctx.user.id)),
});

a.post('/cash-floats/:id/payments', {
  summary: 'Add cash payment from float',
  permission: 'registers.financial.create',
  params: idParam,
  body: z.object({
    payee: z.string().trim().min(1),
    amount: z.number().positive(),
    purpose: z.string().trim().min(1),
    paymentDate: z.string().optional(),
    receiptRef: z.string().trim().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => svc.addCashPayment(db, params.id, body, ctx),
});

a.post('/cash-floats/:id/counts', {
  summary: 'Record cash count for float',
  permission: 'registers.financial.create',
  params: idParam,
  body: z.object({
    countedAmount: z.number().min(0),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => audited(ctx, 'cash_count', 'create', params.id, body, (trx) => svc.recordCount(trx, params.id, body, ctx.user.id)),
});

// ── Bank Accounts ──────────────────────────────────────────────────────────

a.get('/bank-accounts', {
  summary: 'List bank accounts',
  permission: 'registers.financial.view',
  handler: ({ ctx }) => svc.listBankAccounts(db, ctx),
});

a.get('/bank-accounts/:id', {
  summary: 'Bank account detail',
  permission: 'registers.financial.view',
  params: idParam,
  handler: ({ ctx, params }) => svc.getBankAccount(db, ctx, params.id),
});

a.post('/bank-accounts', {
  summary: 'Create bank account',
  permission: 'registers.financial.create',
  body: z.object({
    accountName: z.string().trim().min(2),
    bankName: z.string().trim().min(2),
    accountNo: z.string().trim().min(2),
    currency: z.string().trim().optional(),
    ownerUnitId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => audited(ctx, 'bank_account', 'create', null, body, (trx) => svc.createBankAccount(trx, body, ctx.user.id)),
});

a.post('/bank-accounts/:id/statements', {
  summary: 'Add bank statement',
  permission: 'registers.financial.create',
  params: idParam,
  body: z.object({
    statementDate: z.string(),
    statementBalance: z.number(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => audited(ctx, 'bank_statement', 'create', params.id, body, (trx) => svc.addStatement(trx, params.id, body, ctx.user.id)),
});

// ── Investments ────────────────────────────────────────────────────────────

a.get('/investments', {
  summary: 'List investments',
  permission: 'registers.financial.view',
  handler: ({ ctx }) => svc.listInvestments(db, ctx),
});

a.get('/investments/:id', {
  summary: 'Investment detail',
  permission: 'registers.financial.view',
  params: idParam,
  handler: ({ ctx, params }) => svc.getInvestment(db, ctx, params.id),
});

a.post('/investments', {
  summary: 'Create investment',
  permission: 'registers.financial.create',
  body: z.object({
    investmentType: z.enum(['fixed_deposit', 't_bill', 'bond', 'money_market', 'other']),
    institution: z.string().trim().min(2),
    amount: z.number().positive(),
    ratePct: z.number().min(0),
    startDate: z.string(),
    maturityDate: z.string(),
    ownerUnitId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => audited(ctx, 'investment', 'create', null, body, (trx) => svc.createInvestment(trx, body, ctx.user.id)),
});

a.post('/investments/:id/mature', {
  summary: 'Mark investment as matured',
  permission: 'registers.financial.create',
  params: idParam,
  body: z.object({
    actualInterest: z.number().min(0),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => audited(ctx, 'investment', 'update', params.id, body, (trx) => svc.matureInvestment(trx, params.id, body, ctx.user.id)),
});

// ── Loans Receivable ───────────────────────────────────────────────────────

a.get('/loans-receivable', {
  summary: 'List loans receivable',
  permission: 'registers.financial.view',
  handler: ({ ctx }) => svc.listLoansReceivable(db, ctx),
});

a.get('/loans-receivable/:id', {
  summary: 'Loan receivable detail',
  permission: 'registers.financial.view',
  params: idParam,
  handler: ({ ctx, params }) => svc.getLoanReceivable(db, ctx, params.id),
});

a.post('/loans-receivable', {
  summary: 'Create loan receivable',
  permission: 'registers.financial.create',
  body: z.object({
    borrowerName: z.string().trim().min(2),
    loanRef: z.string().trim().optional().nullable(),
    amount: z.number().positive(),
    ratePct: z.number().min(0),
    startDate: z.string(),
    endDate: z.string().optional().nullable(),
    ownerUnitId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => audited(ctx, 'loan_receivable', 'create', null, body, (trx) => svc.createLoanReceivable(trx, body, ctx.user.id)),
});

a.post('/loans-receivable/:id/repayments', {
  summary: 'Record loan receivable repayment',
  permission: 'registers.financial.create',
  params: idParam,
  body: z.object({
    amount: z.number().positive(),
    repaymentDate: z.string().optional(),
    receiptRef: z.string().trim().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => svc.recordRepaymentReceivable(db, params.id, body, ctx),
});

// ── Loans Payable ──────────────────────────────────────────────────────────

a.get('/loans-payable', {
  summary: 'List loans payable',
  permission: 'registers.financial.view',
  handler: ({ ctx }) => svc.listLoansPayable(db, ctx),
});

a.get('/loans-payable/:id', {
  summary: 'Loan payable detail',
  permission: 'registers.financial.view',
  params: idParam,
  handler: ({ ctx, params }) => svc.getLoanPayable(db, ctx, params.id),
});

a.post('/loans-payable', {
  summary: 'Create loan payable',
  permission: 'registers.financial.create',
  body: z.object({
    lenderName: z.string().trim().min(2),
    loanRef: z.string().trim().optional().nullable(),
    amount: z.number().positive(),
    ratePct: z.number().min(0),
    startDate: z.string(),
    endDate: z.string().optional().nullable(),
    ownerUnitId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => audited(ctx, 'loan_payable', 'create', null, body, (trx) => svc.createLoanPayable(trx, body, ctx.user.id)),
});

a.post('/loans-payable/:id/repayments', {
  summary: 'Record loan payable repayment',
  permission: 'registers.financial.create',
  params: idParam,
  body: z.object({
    amount: z.number().positive(),
    repaymentDate: z.string().optional(),
    paymentRef: z.string().trim().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => svc.recordRepaymentPayable(db, params.id, body, ctx),
});

// ── Pensions ───────────────────────────────────────────────────────────────

a.get('/pensions', {
  summary: 'List pensions',
  permission: 'registers.financial.view',
  handler: ({ ctx }) => svc.listPensions(db, ctx),
});

a.get('/pensions/:id', {
  summary: 'Pension detail',
  permission: 'registers.financial.view',
  params: idParam,
  handler: ({ ctx, params }) => svc.getPension(db, ctx, params.id),
});

a.post('/pensions', {
  summary: 'Create pension record',
  permission: 'registers.financial.create',
  body: z.object({
    staffName: z.string().trim().min(2),
    staffNo: z.string().trim().optional().nullable(),
    idNo: z.string().trim().optional().nullable(),
    monthlyPension: z.number().positive(),
    ownerUnitId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => audited(ctx, 'pension', 'create', null, body, (trx) => svc.createPension(trx, body, ctx.user.id)),
});

a.post('/pensions/:id/payments', {
  summary: 'Record pension payment',
  permission: 'registers.financial.create',
  params: idParam,
  body: z.object({
    amount: z.number().positive(),
    paymentDate: z.string().optional(),
    periodMonth: z.string().trim().optional().nullable(),
    paymentRef: z.string().trim().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => svc.recordPensionPayment(db, params.id, body, ctx),
});

// ── Contingent Liabilities ─────────────────────────────────────────────────

a.get('/contingent-liabilities', {
  summary: 'List contingent liabilities',
  permission: 'registers.financial.view',
  handler: ({ ctx }) => svc.listContingentLiabilities(db, ctx),
});

a.get('/contingent-liabilities/:id', {
  summary: 'Contingent liability detail',
  permission: 'registers.financial.view',
  params: idParam,
  handler: ({ ctx, params }) => svc.getContingentLiability(db, ctx, params.id),
});

a.post('/contingent-liabilities', {
  summary: 'Create contingent liability',
  permission: 'registers.financial.create',
  body: z.object({
    description: z.string().trim().min(2),
    counterparty: z.string().trim().optional().nullable(),
    estimatedAmount: z.number().positive(),
    probability: z.enum(['remote', 'possible', 'probable']).optional(),
    expectedPaymentDate: z.string().optional().nullable(),
    ownerUnitId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => audited(ctx, 'contingent_liability', 'create', null, body, (trx) => svc.createContingentLiability(trx, body, ctx.user.id)),
});

a.patch('/contingent-liabilities/:id', {
  summary: 'Update contingent liability',
  permission: 'registers.financial.create',
  params: idParam,
  body: z.object({
    description: z.string().trim().min(2).optional(),
    counterparty: z.string().trim().optional().nullable(),
    estimatedAmount: z.number().positive().optional(),
    probability: z.enum(['remote', 'possible', 'probable']).optional(),
    expectedPaymentDate: z.string().optional().nullable(),
    ownerUnitId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => audited(ctx, 'contingent_liability', 'update', params.id, body, (trx) => svc.updateContingentLiability(trx, params.id, body, ctx.user.id)),
});

a.post('/contingent-liabilities/:id/crystallise', {
  summary: 'Crystallise contingent liability',
  permission: 'registers.financial.create',
  params: idParam,
  handler: ({ ctx, params }) => audited(ctx, 'contingent_liability', 'update', params.id, undefined, (trx) => svc.crystallise(trx, params.id, ctx.user.id)),
});

// ── Accruals ───────────────────────────────────────────────────────────────

a.get('/accruals', {
  summary: 'List accruals',
  permission: 'registers.financial.view',
  handler: ({ ctx }) => svc.listAccruals(db, ctx),
});

a.get('/accruals/:id', {
  summary: 'Accrual detail',
  permission: 'registers.financial.view',
  params: idParam,
  handler: ({ ctx, params }) => svc.getAccrual(db, ctx, params.id),
});

a.post('/accruals', {
  summary: 'Create accrual',
  permission: 'registers.financial.create',
  body: z.object({
    description: z.string().trim().min(2),
    amount: z.number().positive(),
    dueDate: z.string().optional().nullable(),
    ownerUnitId: z.string().uuid().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, body }) => audited(ctx, 'accrual', 'create', null, body, (trx) => svc.createAccrual(trx, body, ctx.user.id)),
});

a.post('/accruals/:id/utilise', {
  summary: 'Record accrual utilisation',
  permission: 'registers.financial.create',
  params: idParam,
  body: z.object({
    amount: z.number().positive(),
    notes: z.string().trim().optional().nullable(),
  }),
  handler: ({ ctx, params, body }) => svc.recordUtilisation(db, params.id, body, ctx),
});

a.post('/accruals/:id/reverse', {
  summary: 'Reverse an accrual',
  permission: 'registers.financial.create',
  params: idParam,
  handler: ({ ctx, params }) => audited(ctx, 'accrual', 'update', params.id, undefined, (trx) => svc.reverseAccrual(trx, params.id, ctx.user.id)),
});

// ── Datasets ───────────────────────────────────────────────────────────────

registerDataset({
  key: 'imprest',
  label: 'Imprest register',
  module: 'finance_registers',
  from: `finance.imprest i LEFT JOIN core.org_unit ou ON ou.id = i.owner_unit_id`,
  viewPermission: 'registers.financial.view',
  pk: 'i.id',
  searchColumns: ['i.staff_name', 'i.staff_no', 'i.purpose'],
  columns: [
    { key: 'staff_name', label: 'Staff name', type: 'text', sql: 'i.staff_name', width: 28 },
    { key: 'staff_no', label: 'Staff no.', type: 'text', sql: "COALESCE(i.staff_no,'—')", width: 14 },
    { key: 'owner_dept', label: 'Department', type: 'text', sql: 'ou.name', width: 26 },
    { key: 'amount', label: 'Issued (KES)', type: 'money', sql: 'i.amount', width: 16 },
    { key: 'balance', label: 'Balance (KES)', type: 'money', sql: 'i.amount - i.surrendered_amount - i.cash_returned', width: 16 },
    { key: 'purpose', label: 'Purpose', type: 'text', sql: 'i.purpose', width: 30 },
    { key: 'issued_on', label: 'Issued on', type: 'date', sql: 'i.issued_on', width: 12 },
    { key: 'due_by', label: 'Due by', type: 'date', sql: 'i.due_by', width: 12 },
    { key: 'state', label: 'State', type: 'enum', sql: 'i.state', enumValues: ['outstanding', 'partial', 'surrendered', 'overdue', 'cancelled'], width: 12 },
  ],
  defaultColumns: ['staff_name', 'staff_no', 'owner_dept', 'amount', 'balance', 'due_by', 'state'],
  defaultSort: [{ field: 'due_by', dir: 'asc' }],
  dateFields: ['issued_on', 'due_by'],
  scope: deptScope('i.owner_unit_id', 'registers.financial.view'),
});

registerDataset({
  key: 'payables',
  label: 'Accounts payable',
  module: 'finance_registers',
  from: `finance.payable p LEFT JOIN core.org_unit ou ON ou.id = p.owner_unit_id`,
  viewPermission: 'registers.financial.view',
  pk: 'p.id',
  searchColumns: ['p.supplier_name', 'p.invoice_ref'],
  columns: [
    { key: 'supplier_name', label: 'Supplier', type: 'text', sql: 'p.supplier_name', width: 28 },
    { key: 'owner_dept', label: 'Department', type: 'text', sql: 'ou.name', width: 26 },
    { key: 'invoice_ref', label: 'Invoice ref', type: 'text', sql: "COALESCE(p.invoice_ref,'—')", width: 20 },
    { key: 'invoice_date', label: 'Invoice date', type: 'date', sql: 'p.invoice_date', width: 12 },
    { key: 'due_date', label: 'Due date', type: 'date', sql: 'p.due_date', width: 12 },
    { key: 'amount', label: 'Invoice (KES)', type: 'money', sql: 'p.amount', width: 16 },
    { key: 'amount_paid', label: 'Paid (KES)', type: 'money', sql: 'p.amount_paid', width: 14 },
    { key: 'balance', label: 'Balance (KES)', type: 'money', sql: 'p.amount - p.amount_paid', width: 14 },
    { key: 'state', label: 'State', type: 'enum', sql: 'p.state', enumValues: ['open', 'partial', 'paid', 'overdue', 'disputed', 'cancelled'], width: 10 },
  ],
  defaultColumns: ['supplier_name', 'owner_dept', 'invoice_ref', 'due_date', 'amount', 'balance', 'state'],
  defaultSort: [{ field: 'due_date', dir: 'asc' }],
  dateFields: ['invoice_date', 'due_date'],
  scope: deptScope('p.owner_unit_id', 'registers.financial.view'),
});

registerDataset({
  key: 'receivables',
  label: 'Accounts receivable',
  module: 'finance_registers',
  from: `finance.receivable r LEFT JOIN core.org_unit ou ON ou.id = r.owner_unit_id`,
  viewPermission: 'registers.financial.view',
  pk: 'r.id',
  searchColumns: ['r.debtor_name', 'r.invoice_ref'],
  columns: [
    { key: 'debtor_name', label: 'Debtor', type: 'text', sql: 'r.debtor_name', width: 28 },
    { key: 'owner_dept', label: 'Department', type: 'text', sql: 'ou.name', width: 26 },
    { key: 'invoice_ref', label: 'Invoice ref', type: 'text', sql: "COALESCE(r.invoice_ref,'—')", width: 20 },
    { key: 'due_date', label: 'Due date', type: 'date', sql: 'r.due_date', width: 12 },
    { key: 'amount', label: 'Invoice (KES)', type: 'money', sql: 'r.amount', width: 16 },
    { key: 'amount_received', label: 'Received (KES)', type: 'money', sql: 'r.amount_received', width: 16 },
    { key: 'balance', label: 'Outstanding (KES)', type: 'money', sql: 'r.amount - r.amount_received', width: 18 },
    { key: 'state', label: 'State', type: 'enum', sql: 'r.state', enumValues: ['open', 'partial', 'received', 'overdue', 'written_off', 'disputed', 'cancelled'], width: 12 },
  ],
  defaultColumns: ['debtor_name', 'owner_dept', 'invoice_ref', 'due_date', 'amount', 'balance', 'state'],
  defaultSort: [{ field: 'due_date', dir: 'asc' }],
  dateFields: ['invoice_date', 'due_date'],
  scope: deptScope('r.owner_unit_id', 'registers.financial.view'),
});

registerDataset({
  key: 'investments',
  label: 'Investments',
  module: 'finance_registers',
  from: `finance.investment inv LEFT JOIN core.org_unit ou ON ou.id = inv.owner_unit_id`,
  viewPermission: 'registers.financial.view',
  pk: 'inv.id',
  searchColumns: ['inv.institution'],
  columns: [
    { key: 'investment_type', label: 'Type', type: 'enum', sql: 'inv.investment_type', enumValues: ['fixed_deposit', 't_bill', 'bond', 'money_market', 'other'], width: 14 },
    { key: 'institution', label: 'Institution', type: 'text', sql: 'inv.institution', width: 24 },
    { key: 'amount', label: 'Principal (KES)', type: 'money', sql: 'inv.amount', width: 18 },
    { key: 'rate_pct', label: 'Rate %', type: 'number', sql: 'inv.rate_pct', width: 8 },
    { key: 'start_date', label: 'Start', type: 'date', sql: 'inv.start_date', width: 12 },
    { key: 'maturity_date', label: 'Maturity', type: 'date', sql: 'inv.maturity_date', width: 12 },
    { key: 'expected_interest', label: 'Expected interest (KES)', type: 'money', sql: 'inv.expected_interest', width: 20 },
    { key: 'actual_interest', label: 'Actual interest (KES)', type: 'money', sql: 'inv.actual_interest', width: 20 },
    { key: 'state', label: 'State', type: 'enum', sql: 'inv.state', enumValues: ['active', 'matured', 'rolled_over', 'withdrawn'], width: 10 },
  ],
  defaultColumns: ['investment_type', 'institution', 'amount', 'rate_pct', 'maturity_date', 'state'],
  defaultSort: [{ field: 'maturity_date', dir: 'asc' }],
  dateFields: ['start_date', 'maturity_date'],
  scope: deptScope('inv.owner_unit_id', 'registers.financial.view'),
});

registerDataset({
  key: 'loans_receivable',
  label: 'Loans receivable',
  module: 'finance_registers',
  from: `finance.loan_receivable lr LEFT JOIN core.org_unit ou ON ou.id = lr.owner_unit_id`,
  viewPermission: 'registers.financial.view',
  pk: 'lr.id',
  searchColumns: ['lr.borrower_name', 'lr.loan_ref'],
  columns: [
    { key: 'borrower_name', label: 'Borrower', type: 'text', sql: 'lr.borrower_name', width: 28 },
    { key: 'loan_ref', label: 'Loan ref', type: 'text', sql: "COALESCE(lr.loan_ref,'—')", width: 18 },
    { key: 'amount', label: 'Principal (KES)', type: 'money', sql: 'lr.amount', width: 18 },
    { key: 'rate_pct', label: 'Rate %', type: 'number', sql: 'lr.rate_pct', width: 8 },
    { key: 'start_date', label: 'Start', type: 'date', sql: 'lr.start_date', width: 12 },
    { key: 'end_date', label: 'End', type: 'date', sql: 'lr.end_date', width: 12 },
    { key: 'total_repaid', label: 'Repaid (KES)', type: 'money', sql: 'lr.total_repaid', width: 16 },
    { key: 'outstanding', label: 'Outstanding (KES)', type: 'money', sql: 'lr.amount - lr.total_repaid', width: 18 },
    { key: 'state', label: 'State', type: 'enum', sql: 'lr.state', enumValues: ['active', 'fully_repaid', 'defaulted', 'written_off'], width: 12 },
  ],
  defaultColumns: ['borrower_name', 'loan_ref', 'amount', 'total_repaid', 'outstanding', 'state'],
  defaultSort: [{ field: 'end_date', dir: 'asc' }],
  dateFields: ['start_date', 'end_date'],
  scope: deptScope('lr.owner_unit_id', 'registers.financial.view'),
});

registerDataset({
  key: 'loans_payable',
  label: 'Loans payable',
  module: 'finance_registers',
  from: `finance.loan_payable lp LEFT JOIN core.org_unit ou ON ou.id = lp.owner_unit_id`,
  viewPermission: 'registers.financial.view',
  pk: 'lp.id',
  searchColumns: ['lp.lender_name', 'lp.loan_ref'],
  columns: [
    { key: 'lender_name', label: 'Lender', type: 'text', sql: 'lp.lender_name', width: 28 },
    { key: 'loan_ref', label: 'Loan ref', type: 'text', sql: "COALESCE(lp.loan_ref,'—')", width: 18 },
    { key: 'amount', label: 'Principal (KES)', type: 'money', sql: 'lp.amount', width: 18 },
    { key: 'rate_pct', label: 'Rate %', type: 'number', sql: 'lp.rate_pct', width: 8 },
    { key: 'start_date', label: 'Start', type: 'date', sql: 'lp.start_date', width: 12 },
    { key: 'end_date', label: 'End', type: 'date', sql: 'lp.end_date', width: 12 },
    { key: 'total_repaid', label: 'Repaid (KES)', type: 'money', sql: 'lp.total_repaid', width: 16 },
    { key: 'outstanding', label: 'Outstanding (KES)', type: 'money', sql: 'lp.amount - lp.total_repaid', width: 18 },
    { key: 'state', label: 'State', type: 'enum', sql: 'lp.state', enumValues: ['active', 'fully_repaid', 'defaulted'], width: 12 },
  ],
  defaultColumns: ['lender_name', 'loan_ref', 'amount', 'total_repaid', 'outstanding', 'state'],
  defaultSort: [{ field: 'end_date', dir: 'asc' }],
  dateFields: ['start_date', 'end_date'],
  scope: deptScope('lp.owner_unit_id', 'registers.financial.view'),
});

registerDataset({
  key: 'pensions',
  label: 'Pensions payable',
  module: 'finance_registers',
  from: `finance.pension pen LEFT JOIN core.org_unit ou ON ou.id = pen.owner_unit_id`,
  viewPermission: 'registers.financial.view',
  pk: 'pen.id',
  searchColumns: ['pen.staff_name', 'pen.staff_no', 'pen.id_no'],
  columns: [
    { key: 'staff_name', label: 'Pensioner', type: 'text', sql: 'pen.staff_name', width: 28 },
    { key: 'staff_no', label: 'Staff no.', type: 'text', sql: "COALESCE(pen.staff_no,'—')", width: 14 },
    { key: 'id_no', label: 'ID no.', type: 'text', sql: "COALESCE(pen.id_no,'—')", width: 14 },
    { key: 'owner_dept', label: 'Department', type: 'text', sql: 'ou.name', width: 26 },
    { key: 'monthly_pension', label: 'Monthly (KES)', type: 'money', sql: 'pen.monthly_pension', width: 16 },
    { key: 'total_paid', label: 'Total paid (KES)', type: 'money', sql: 'pen.total_paid', width: 16 },
    { key: 'state', label: 'State', type: 'enum', sql: 'pen.state', enumValues: ['active', 'suspended', 'deceased', 'closed'], width: 10 },
  ],
  defaultColumns: ['staff_name', 'staff_no', 'owner_dept', 'monthly_pension', 'total_paid', 'state'],
  defaultSort: [{ field: 'staff_name', dir: 'asc' }],
  dateFields: [],
  scope: deptScope('pen.owner_unit_id', 'registers.financial.view'),
});

registerDataset({
  key: 'contingent_liabilities',
  label: 'Contingent liabilities',
  module: 'finance_registers',
  from: `finance.contingent_liability cl LEFT JOIN core.org_unit ou ON ou.id = cl.owner_unit_id`,
  viewPermission: 'registers.financial.view',
  pk: 'cl.id',
  searchColumns: ['cl.description', 'cl.counterparty'],
  columns: [
    { key: 'description', label: 'Description', type: 'text', sql: 'cl.description', width: 36 },
    { key: 'counterparty', label: 'Counterparty', type: 'text', sql: "COALESCE(cl.counterparty,'—')", width: 26 },
    { key: 'owner_dept', label: 'Department', type: 'text', sql: 'ou.name', width: 26 },
    { key: 'estimated_amount', label: 'Estimated (KES)', type: 'money', sql: 'cl.estimated_amount', width: 18 },
    { key: 'probability', label: 'Probability', type: 'enum', sql: 'cl.probability', enumValues: ['remote', 'possible', 'probable'], width: 10 },
    { key: 'expected_payment_date', label: 'Expected payment', type: 'date', sql: 'cl.expected_payment_date', width: 16 },
    { key: 'state', label: 'State', type: 'enum', sql: 'cl.state', enumValues: ['open', 'crystallised', 'closed', 'lapsed'], width: 12 },
  ],
  defaultColumns: ['description', 'counterparty', 'estimated_amount', 'probability', 'expected_payment_date', 'state'],
  defaultSort: [{ field: 'probability', dir: 'desc' }, { field: 'expected_payment_date', dir: 'asc' }],
  dateFields: ['expected_payment_date'],
  scope: deptScope('cl.owner_unit_id', 'registers.financial.view'),
});

registerDataset({
  key: 'accruals',
  label: 'Accruals and provisions',
  module: 'finance_registers',
  from: `finance.accrual a LEFT JOIN core.org_unit ou ON ou.id = a.owner_unit_id`,
  viewPermission: 'registers.financial.view',
  pk: 'a.id',
  searchColumns: ['a.description'],
  columns: [
    { key: 'description', label: 'Description', type: 'text', sql: 'a.description', width: 36 },
    { key: 'owner_dept', label: 'Department', type: 'text', sql: 'ou.name', width: 26 },
    { key: 'amount', label: 'Amount (KES)', type: 'money', sql: 'a.amount', width: 16 },
    { key: 'utilised_amount', label: 'Utilised (KES)', type: 'money', sql: 'a.utilised_amount', width: 16 },
    { key: 'balance', label: 'Balance (KES)', type: 'money', sql: 'a.amount - a.utilised_amount', width: 16 },
    { key: 'due_date', label: 'Due date', type: 'date', sql: 'a.due_date', width: 12 },
    { key: 'state', label: 'State', type: 'enum', sql: 'a.state', enumValues: ['open', 'partial', 'utilised', 'overdue', 'cancelled', 'reversed'], width: 10 },
  ],
  defaultColumns: ['description', 'owner_dept', 'amount', 'balance', 'due_date', 'state'],
  defaultSort: [{ field: 'due_date', dir: 'asc' }],
  dateFields: ['due_date'],
  scope: deptScope('a.owner_unit_id', 'registers.financial.view'),
});

registerDataset({
  key: 'cash_floats',
  label: 'Cash floats',
  module: 'finance_registers',
  from: `finance.cash_float cf LEFT JOIN core.org_unit ou ON ou.id = cf.owner_unit_id`,
  viewPermission: 'registers.financial.view',
  pk: 'cf.id',
  searchColumns: ['cf.float_name', 'cf.custodian_name'],
  columns: [
    { key: 'float_name', label: 'Float name', type: 'text', sql: 'cf.float_name', width: 32 },
    { key: 'owner_dept', label: 'Department', type: 'text', sql: 'ou.name', width: 26 },
    { key: 'custodian_name', label: 'Custodian', type: 'text', sql: 'cf.custodian_name', width: 24 },
    { key: 'float_amount', label: 'Float amount (KES)', type: 'money', sql: 'cf.float_amount', width: 18 },
    { key: 'state', label: 'State', type: 'enum', sql: 'cf.state', enumValues: ['active', 'closed'], width: 10 },
  ],
  defaultColumns: ['float_name', 'owner_dept', 'custodian_name', 'float_amount', 'state'],
  defaultSort: [{ field: 'float_name', dir: 'asc' }],
  dateFields: [],
  scope: deptScope('cf.owner_unit_id', 'registers.financial.view'),
});

registerDataset({
  key: 'bank_accounts',
  label: 'Bank accounts',
  module: 'finance_registers',
  from: `finance.bank_account ba LEFT JOIN core.org_unit ou ON ou.id = ba.owner_unit_id`,
  viewPermission: 'registers.financial.view',
  pk: 'ba.id',
  searchColumns: ['ba.account_name', 'ba.bank_name', 'ba.account_no'],
  columns: [
    { key: 'account_name', label: 'Account name', type: 'text', sql: 'ba.account_name', width: 30 },
    { key: 'owner_dept', label: 'Department', type: 'text', sql: 'ou.name', width: 26 },
    { key: 'bank_name', label: 'Bank', type: 'text', sql: 'ba.bank_name', width: 24 },
    { key: 'account_no', label: 'Account no.', type: 'text', sql: 'ba.account_no', width: 18 },
    { key: 'currency', label: 'Currency', type: 'text', sql: 'ba.currency', width: 10 },
    { key: 'register_balance', label: 'Register balance', type: 'money', sql: 'ba.register_balance', width: 18 },
    { key: 'state', label: 'State', type: 'enum', sql: 'ba.state', enumValues: ['active', 'closed'], width: 10 },
  ],
  defaultColumns: ['account_name', 'owner_dept', 'bank_name', 'account_no', 'currency', 'register_balance', 'state'],
  defaultSort: [{ field: 'account_name', dir: 'asc' }],
  dateFields: [],
  scope: deptScope('ba.owner_unit_id', 'registers.financial.view'),
});
