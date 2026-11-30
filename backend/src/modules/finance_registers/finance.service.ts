import type { Db } from '../../platform/db.js';
import type { Ctx } from '../../platform/context.js';
import { badRequest, forbidden, notFound, invalidState } from '../../platform/errors.js';
import { newId } from '../../utils/conventions.js';
import { audit } from '../audit/audit.service.js';
import { scopeFor } from '../iam/permissions.js';

// ── Dept-scope helpers (registers.financial.view is a dept-scoped permission) ──

const FIN_PERM = 'registers.financial.view';

function applyFinScope(q: ReturnType<Db['queryBuilder']>, ctx: Ctx, col: string): void {
  const s = scopeFor(ctx.user, FIN_PERM);
  if (s.countyWide) return;
  if (s.departmentIds.length) q.whereIn(col, s.departmentIds);
  else q.whereRaw('false');
}

function checkFinAccess(ctx: Ctx, ownerUnitId: string | undefined | null): void {
  const s = scopeFor(ctx.user, FIN_PERM);
  if (s.countyWide || !ownerUnitId) return;
  if (!s.departmentIds.includes(ownerUnitId)) throw forbidden();
}

// ── Types ──────────────────────────────────────────────────────────────────

export interface ImprestRow {
  id: string;
  staff_id: string;
  staff_name: string;
  staff_no?: string;
  amount: string;
  purpose: string;
  issued_on: string;
  due_by: string;
  surrendered_amount: string;
  cash_returned: string;
  state: string;
  owner_unit_id?: string;
  notes?: string;
}

export interface ImprestDetail extends ImprestRow {
  owner_unit_name?: string;
  is_overdue: boolean;
}

export interface ImprestInput {
  staffId?: string | null;
  staffName: string;
  staffNo?: string | null;
  amount: number;
  purpose: string;
  issuedOn?: string;
  dueBy: string;
  ownerUnitId?: string | null;
  warrantNo?: string | null;
  currency?: string;
  notes?: string | null;
}

export interface PayableRow {
  id: string;
  supplier_name: string;
  invoice_ref?: string;
  invoice_date?: string;
  due_date?: string;
  amount: string;
  amount_paid: string;
  state: string;
  owner_unit_id?: string;
  notes?: string;
}

export interface PayableDetail extends PayableRow {
  owner_unit_name?: string;
  payments: PaymentRecord[];
}

export interface PaymentRecord {
  id: string;
  payment_date: string;
  amount: string;
  payment_ref?: string;
  notes?: string;
}

export interface PayableInput {
  supplierName: string;
  invoiceRef?: string | null;
  invoiceDate?: string | null;
  dueDate?: string | null;
  amount: number;
  ownerUnitId?: string | null;
  notes?: string | null;
}

export interface ReceivableRow {
  id: string;
  debtor_name: string;
  invoice_ref?: string;
  invoice_date?: string;
  due_date?: string;
  amount: string;
  amount_received: string;
  state: string;
  owner_unit_id?: string;
  notes?: string;
}

export interface ReceivableDetail extends ReceivableRow {
  owner_unit_name?: string;
  receipts: ReceiptRecord[];
}

export interface ReceiptRecord {
  id: string;
  receipt_date: string;
  amount: string;
  receipt_ref?: string;
  notes?: string;
}

export interface ReceivableInput {
  debtorName: string;
  invoiceRef?: string | null;
  invoiceDate?: string | null;
  dueDate?: string | null;
  amount: number;
  ownerUnitId?: string | null;
  notes?: string | null;
}

export interface FloatRow {
  id: string;
  float_name: string;
  float_amount: string;
  custodian_name?: string;
  state: string;
  owner_unit_id?: string;
}

export interface FloatDetail extends FloatRow {
  custodian_id?: string;
  owner_unit_name?: string;
  payments: CashPaymentRecord[];
  counts: CashCountRecord[];
  balance: string;
}

export interface CashPaymentRecord {
  id: string;
  payment_date: string;
  payee: string;
  amount: string;
  purpose: string;
  receipt_ref?: string;
  notes?: string;
}

export interface CashCountRecord {
  id: string;
  count_date: string;
  counted_amount: string;
  variance?: string;
  state: string;
  notes?: string;
}

export interface FloatInput {
  floatName: string;
  floatAmount: number;
  custodianId?: string | null;
  custodianName?: string | null;
  ownerUnitId?: string | null;
  notes?: string | null;
}

export interface BankAccountRow {
  id: string;
  account_name: string;
  bank_name: string;
  account_no: string;
  currency: string;
  register_balance: string;
  state: string;
  owner_unit_id?: string;
}

export interface BankAccountDetail extends BankAccountRow {
  owner_unit_name?: string;
  statements: BankStatementRecord[];
}

export interface BankStatementRecord {
  id: string;
  statement_date: string;
  statement_balance: string;
  reconciliation_diff?: string;
  notes?: string;
}

export interface BankAccountInput {
  accountName: string;
  bankName: string;
  accountNo: string;
  currency?: string;
  ownerUnitId?: string | null;
  notes?: string | null;
}

export interface InvestmentRow {
  id: string;
  investment_type: string;
  institution: string;
  amount: string;
  rate_pct: string;
  start_date: string;
  maturity_date: string;
  expected_interest?: string;
  actual_interest?: string;
  state: string;
  owner_unit_id?: string;
}

export interface InvestmentDetail extends InvestmentRow {
  owner_unit_name?: string;
}

export interface InvestmentInput {
  investmentType: string;
  institution: string;
  amount: number;
  ratePct: number;
  startDate: string;
  maturityDate: string;
  ownerUnitId?: string | null;
  notes?: string | null;
}

export interface LoanRow {
  id: string;
  amount: string;
  rate_pct: string;
  start_date: string;
  end_date?: string;
  total_repaid: string;
  state: string;
  owner_unit_id?: string;
}

export interface LoanReceivableRow extends LoanRow {
  borrower_name: string;
  loan_ref?: string;
}

export interface LoanPayableRow extends LoanRow {
  lender_name: string;
  loan_ref?: string;
}

export interface LoanRepaymentRecord {
  id: string;
  repayment_date: string;
  amount: string;
  receipt_ref?: string;
  payment_ref?: string;
  notes?: string;
}

export interface LoanReceivableDetail extends LoanReceivableRow {
  owner_unit_name?: string;
  repayments: LoanRepaymentRecord[];
}

export interface LoanPayableDetail extends LoanPayableRow {
  owner_unit_name?: string;
  repayments: LoanRepaymentRecord[];
}

export interface LoanReceivableInput {
  borrowerName: string;
  loanRef?: string | null;
  amount: number;
  ratePct: number;
  startDate: string;
  endDate?: string | null;
  ownerUnitId?: string | null;
  notes?: string | null;
}

export interface LoanPayableInput {
  lenderName: string;
  loanRef?: string | null;
  amount: number;
  ratePct: number;
  startDate: string;
  endDate?: string | null;
  ownerUnitId?: string | null;
  notes?: string | null;
}

export interface PensionRow {
  id: string;
  staff_name: string;
  staff_no?: string;
  id_no?: string;
  monthly_pension: string;
  total_paid: string;
  state: string;
  owner_unit_id?: string;
}

export interface PensionDetail extends PensionRow {
  owner_unit_name?: string;
  payments: PensionPaymentRecord[];
}

export interface PensionPaymentRecord {
  id: string;
  payment_date: string;
  amount: string;
  period_month?: string;
  payment_ref?: string;
  notes?: string;
}

export interface PensionInput {
  staffName: string;
  staffNo?: string | null;
  idNo?: string | null;
  monthlyPension: number;
  ownerUnitId?: string | null;
  notes?: string | null;
}

export interface ContingentRow {
  id: string;
  description: string;
  counterparty?: string;
  estimated_amount: string;
  probability: string;
  expected_payment_date?: string;
  state: string;
  owner_unit_id?: string;
}

export interface ContingentInput {
  description: string;
  counterparty?: string | null;
  estimatedAmount: number;
  probability?: string;
  expectedPaymentDate?: string | null;
  ownerUnitId?: string | null;
  notes?: string | null;
}

export interface AccrualRow {
  id: string;
  description: string;
  amount: string;
  due_date?: string;
  utilised_amount: string;
  state: string;
  owner_unit_id?: string;
}

export interface AccrualInput {
  description: string;
  amount: number;
  dueDate?: string | null;
  ownerUnitId?: string | null;
  notes?: string | null;
}

// ── Imprest ────────────────────────────────────────────────────────────────

export async function listImprests(db: Db, ctx: Ctx, filters?: { staffId?: string; state?: string }): Promise<ImprestRow[]> {
  const q = db('finance.imprest as i')
    .leftJoin('core.org_unit as ou', 'ou.id', 'i.owner_unit_id')
    .select('i.*', 'ou.name as owner_unit_name')
    .orderBy('i.due_by', 'asc');
  applyFinScope(q, ctx, 'i.owner_unit_id');
  if (filters?.staffId) q.where('i.staff_id', filters.staffId);
  if (filters?.state) q.where('i.state', filters.state);
  return q;
}

export async function getImprest(db: Db, ctx: Ctx, id: string): Promise<ImprestDetail> {
  const row = await db('finance.imprest as i')
    .leftJoin('core.org_unit as ou', 'ou.id', 'i.owner_unit_id')
    .select('i.*', 'ou.name as owner_unit_name')
    .where('i.id', id)
    .first();
  if (!row) throw notFound('Imprest');
  checkFinAccess(ctx, row.owner_unit_id);
  const today = new Date().toISOString().slice(0, 10);
  const isOverdue = row.due_by < today && !['surrendered', 'cancelled'].includes(row.state);
  return { ...row, is_overdue: isOverdue };
}

export async function createImprest(db: Db, input: ImprestInput, userId: string): Promise<{ id: string }> {
  if (input.staffId) {
    const existing = await db('finance.imprest')
      .where({ staff_id: input.staffId })
      .whereNotIn('state', ['surrendered', 'cancelled'])
      .first('id');
    if (existing) throw invalidState('This staff member already has an outstanding imprest — the previous one must be surrendered before a new one can be issued');
  }

  const id = newId();
  await db('finance.imprest').insert({
    id,
    staff_id: input.staffId ?? null,
    staff_name: input.staffName,
    staff_no: input.staffNo ?? null,
    amount: input.amount,
    purpose: input.purpose,
    issued_on: input.issuedOn ?? undefined,
    due_by: input.dueBy,
    owner_unit_id: input.ownerUnitId ?? null,
    warrant_no: input.warrantNo ?? null,
    currency: input.currency ?? 'KES',
    notes: input.notes ?? null,
    created_by: userId,
    updated_by: userId,
  });
  return { id };
}

export async function recordSurrender(
  db: Db,
  id: string,
  input: { surrenderedAmount: number; cashReturned: number; notes?: string | null },
  ctx: Ctx,
): Promise<void> {
  await db.transaction(async (trx) => {
    const row = await trx('finance.imprest').where({ id }).forUpdate().first();
    if (!row) throw notFound('Imprest');
    if (row.state === 'cancelled') throw invalidState('Cannot record surrender on a cancelled imprest');

    const totalAccountedFor = Number(input.surrenderedAmount) + Number(input.cashReturned);
    const amount = Number(row.amount);
    if (totalAccountedFor > amount) {
      throw badRequest(`Total accounted for (${totalAccountedFor}) exceeds imprest amount (${amount})`);
    }

    const today = new Date().toISOString().slice(0, 10);
    let newState: string;
    if (totalAccountedFor >= amount) {
      newState = 'surrendered';
    } else if (row.due_by < today) {
      newState = 'overdue';
    } else {
      newState = 'partial';
    }

    const after = {
      surrendered_amount: input.surrenderedAmount,
      cash_returned: input.cashReturned,
      state: newState,
      notes: input.notes ?? row.notes,
      updated_by: ctx.user.id,
      row_version: trx.raw('row_version + 1'),
    };
    await trx('finance.imprest').where({ id }).update(after);
    await audit(trx, ctx, { action: 'update', objectType: 'imprest', objectId: id, before: row, after });
  });
}

// ── Payables ───────────────────────────────────────────────────────────────

export async function listPayables(db: Db, ctx: Ctx): Promise<PayableRow[]> {
  const q = db('finance.payable as p')
    .leftJoin('core.org_unit as ou', 'ou.id', 'p.owner_unit_id')
    .select('p.*', 'ou.name as owner_unit_name')
    .orderBy('p.due_date', 'asc');
  applyFinScope(q, ctx, 'p.owner_unit_id');
  return q;
}

export async function getPayable(db: Db, ctx: Ctx, id: string): Promise<PayableDetail> {
  const row = await db('finance.payable as p')
    .leftJoin('core.org_unit as ou', 'ou.id', 'p.owner_unit_id')
    .select('p.*', 'ou.name as owner_unit_name')
    .where('p.id', id)
    .first();
  if (!row) throw notFound('Payable');
  checkFinAccess(ctx, row.owner_unit_id);
  const payments = await db('finance.payable_payment').where({ payable_id: id }).orderBy('payment_date', 'asc');
  return { ...row, payments };
}

export async function createPayable(db: Db, input: PayableInput, userId: string): Promise<{ id: string }> {
  const id = newId();
  await db('finance.payable').insert({
    id,
    supplier_name: input.supplierName,
    invoice_ref: input.invoiceRef ?? null,
    invoice_date: input.invoiceDate ?? null,
    due_date: input.dueDate ?? null,
    amount: input.amount,
    owner_unit_id: input.ownerUnitId ?? null,
    notes: input.notes ?? null,
    created_by: userId,
    updated_by: userId,
  });
  return { id };
}

export async function recordPayment(
  db: Db,
  payableId: string,
  input: { amount: number; paymentDate?: string; paymentRef?: string | null; notes?: string | null },
  ctx: Ctx,
): Promise<void> {
  await db.transaction(async (trx) => {
    const row = await trx('finance.payable').where({ id: payableId }).forUpdate().first();
    if (!row) throw notFound('Payable');
    if (['paid', 'cancelled'].includes(row.state)) throw invalidState('Cannot add payment to a paid or cancelled payable');

    const outstanding = Number(row.amount) - Number(row.amount_paid);
    if (input.amount > outstanding) {
      throw badRequest(`Payment amount (${input.amount}) exceeds outstanding balance (${outstanding.toFixed(2)})`);
    }

    const payment = {
      id: newId(),
      payable_id: payableId,
      payment_date: input.paymentDate ?? undefined,
      amount: input.amount,
      payment_ref: input.paymentRef ?? null,
      notes: input.notes ?? null,
      created_by: ctx.user.id,
    };
    await trx('finance.payable_payment').insert(payment);
    await audit(trx, ctx, { action: 'create', objectType: 'payable_payment', objectId: payment.id, after: payment });

    const newAmountPaid = Number(row.amount_paid) + Number(input.amount);
    const newState = newAmountPaid >= Number(row.amount) ? 'paid' : 'partial';

    await trx('finance.payable').where({ id: payableId }).update({
      amount_paid: newAmountPaid,
      state: newState,
      updated_by: ctx.user.id,
      row_version: trx.raw('row_version + 1'),
    });
  });
}

// ── Receivables ────────────────────────────────────────────────────────────

export async function listReceivables(db: Db, ctx: Ctx): Promise<ReceivableRow[]> {
  const q = db('finance.receivable as r')
    .leftJoin('core.org_unit as ou', 'ou.id', 'r.owner_unit_id')
    .select('r.*', 'ou.name as owner_unit_name')
    .orderBy('r.due_date', 'asc');
  applyFinScope(q, ctx, 'r.owner_unit_id');
  return q;
}

export async function getReceivable(db: Db, ctx: Ctx, id: string): Promise<ReceivableDetail> {
  const row = await db('finance.receivable as r')
    .leftJoin('core.org_unit as ou', 'ou.id', 'r.owner_unit_id')
    .select('r.*', 'ou.name as owner_unit_name')
    .where('r.id', id)
    .first();
  if (!row) throw notFound('Receivable');
  checkFinAccess(ctx, row.owner_unit_id);
  const receipts = await db('finance.receivable_receipt').where({ receivable_id: id }).orderBy('receipt_date', 'asc');
  return { ...row, receipts };
}

export async function createReceivable(db: Db, input: ReceivableInput, userId: string): Promise<{ id: string }> {
  const id = newId();
  await db('finance.receivable').insert({
    id,
    debtor_name: input.debtorName,
    invoice_ref: input.invoiceRef ?? null,
    invoice_date: input.invoiceDate ?? null,
    due_date: input.dueDate ?? null,
    amount: input.amount,
    owner_unit_id: input.ownerUnitId ?? null,
    notes: input.notes ?? null,
    created_by: userId,
    updated_by: userId,
  });
  return { id };
}

export async function recordReceipt(
  db: Db,
  receivableId: string,
  input: { amount: number; receiptDate?: string; receiptRef?: string | null; notes?: string | null },
  ctx: Ctx,
): Promise<void> {
  await db.transaction(async (trx) => {
    const row = await trx('finance.receivable').where({ id: receivableId }).forUpdate().first();
    if (!row) throw notFound('Receivable');
    if (['received', 'cancelled'].includes(row.state)) throw invalidState('Cannot add receipt to a received or cancelled receivable');

    const outstanding = Number(row.amount) - Number(row.amount_received);
    if (input.amount > outstanding) {
      throw badRequest(`Receipt amount (${input.amount}) exceeds outstanding balance (${outstanding.toFixed(2)})`);
    }

    const receipt = {
      id: newId(),
      receivable_id: receivableId,
      receipt_date: input.receiptDate ?? undefined,
      amount: input.amount,
      receipt_ref: input.receiptRef ?? null,
      notes: input.notes ?? null,
      created_by: ctx.user.id,
    };
    await trx('finance.receivable_receipt').insert(receipt);
    await audit(trx, ctx, { action: 'create', objectType: 'receivable_receipt', objectId: receipt.id, after: receipt });

    const newAmountReceived = Number(row.amount_received) + Number(input.amount);
    await trx('finance.receivable').where({ id: receivableId }).update({
      amount_received: newAmountReceived,
      state: newAmountReceived >= Number(row.amount) ? 'received' : 'partial',
      updated_by: ctx.user.id,
      row_version: trx.raw('row_version + 1'),
    });
  });
}

// ── Cash Float ─────────────────────────────────────────────────────────────

export async function listFloats(db: Db, ctx: Ctx): Promise<FloatRow[]> {
  const q = db('finance.cash_float as cf')
    .leftJoin('core.org_unit as ou', 'ou.id', 'cf.owner_unit_id')
    .select('cf.*', 'ou.name as owner_unit_name')
    .orderBy('cf.float_name', 'asc');
  applyFinScope(q, ctx, 'cf.owner_unit_id');
  return q;
}

export async function getFloat(db: Db, ctx: Ctx, id: string): Promise<FloatDetail> {
  const row = await db('finance.cash_float as cf')
    .leftJoin('core.org_unit as ou', 'ou.id', 'cf.owner_unit_id')
    .select('cf.*', 'ou.name as owner_unit_name')
    .where('cf.id', id)
    .first();
  if (!row) throw notFound('Cash float');
  checkFinAccess(ctx, row.owner_unit_id);

  const payments = await db('finance.cash_payment').where({ float_id: id }).orderBy('payment_date', 'asc');
  const counts = await db('finance.cash_count').where({ float_id: id }).orderBy('count_date', 'asc');
  const totalPaid = payments.reduce((s: number, p: any) => s + Number(p.amount), 0);
  const balance = (Number(row.float_amount) - totalPaid).toFixed(2);

  return { ...row, payments, counts, balance };
}

export async function createFloat(db: Db, input: FloatInput, userId: string): Promise<{ id: string }> {
  const id = newId();
  await db('finance.cash_float').insert({
    id,
    float_name: input.floatName,
    float_amount: input.floatAmount,
    custodian_id: input.custodianId ?? null,
    custodian_name: input.custodianName ?? null,
    owner_unit_id: input.ownerUnitId ?? null,
    notes: input.notes ?? null,
    created_by: userId,
    updated_by: userId,
  });
  return { id };
}

export async function addCashPayment(
  db: Db,
  floatId: string,
  input: { payee: string; amount: number; purpose: string; paymentDate?: string; receiptRef?: string | null; notes?: string | null },
  ctx: Ctx,
): Promise<{ id: string }> {
  return db.transaction(async (trx) => {
    const row = await trx('finance.cash_float').where({ id: floatId }).forUpdate().first();
    if (!row) throw notFound('Cash float');
    if (row.state === 'closed') throw invalidState('Cannot add payment to a closed float');

    const paid = await trx('finance.cash_payment').where({ float_id: floatId }).sum({ total: 'amount' }).first();
    const balance = Number(row.float_amount) - Number(paid?.total ?? 0);
    if (input.amount > balance) {
      throw badRequest(`Payment amount (${input.amount}) exceeds the float balance (${balance.toFixed(2)})`);
    }

    const payment = {
      id: newId(),
      float_id: floatId,
      payment_date: input.paymentDate ?? undefined,
      payee: input.payee,
      amount: input.amount,
      purpose: input.purpose,
      receipt_ref: input.receiptRef ?? null,
      notes: input.notes ?? null,
      created_by: ctx.user.id,
    };
    await trx('finance.cash_payment').insert(payment);
    await audit(trx, ctx, { action: 'create', objectType: 'cash_payment', objectId: payment.id, after: payment });
    return { id: payment.id };
  });
}

export async function recordCount(
  db: Db,
  floatId: string,
  input: { countedAmount: number; notes?: string | null },
  userId: string,
): Promise<{ id: string }> {
  const row = await db('finance.cash_float').where({ id: floatId }).first();
  if (!row) throw notFound('Cash float');

  const payments = await db('finance.cash_payment').where({ float_id: floatId }).select('amount');
  const totalPaid = payments.reduce((s: number, p: any) => s + Number(p.amount), 0);
  const registerBalance = Number(row.float_amount) - totalPaid;
  const variance = Number(input.countedAmount) - registerBalance;

  const id = newId();
  await db('finance.cash_count').insert({
    id,
    float_id: floatId,
    counted_amount: input.countedAmount,
    variance: variance.toFixed(2),
    notes: input.notes ?? null,
    created_by: userId,
  });
  return { id };
}

// ── Bank Accounts ──────────────────────────────────────────────────────────

export async function listBankAccounts(db: Db, ctx: Ctx): Promise<BankAccountRow[]> {
  const q = db('finance.bank_account as ba')
    .leftJoin('core.org_unit as ou', 'ou.id', 'ba.owner_unit_id')
    .select('ba.*', 'ou.name as owner_unit_name')
    .orderBy('ba.account_name', 'asc');
  applyFinScope(q, ctx, 'ba.owner_unit_id');
  return q;
}

export async function getBankAccount(db: Db, ctx: Ctx, id: string): Promise<BankAccountDetail> {
  const row = await db('finance.bank_account as ba')
    .leftJoin('core.org_unit as ou', 'ou.id', 'ba.owner_unit_id')
    .select('ba.*', 'ou.name as owner_unit_name')
    .where('ba.id', id)
    .first();
  if (!row) throw notFound('Bank account');
  checkFinAccess(ctx, row.owner_unit_id);
  const statements = await db('finance.bank_statement').where({ account_id: id }).orderBy('statement_date', 'desc');
  return { ...row, statements };
}

export async function createBankAccount(db: Db, input: BankAccountInput, userId: string): Promise<{ id: string }> {
  const id = newId();
  await db('finance.bank_account').insert({
    id,
    account_name: input.accountName,
    bank_name: input.bankName,
    account_no: input.accountNo,
    currency: input.currency ?? 'KES',
    owner_unit_id: input.ownerUnitId ?? null,
    notes: input.notes ?? null,
    created_by: userId,
    updated_by: userId,
  });
  return { id };
}

export async function addStatement(
  db: Db,
  accountId: string,
  input: { statementDate: string; statementBalance: number; notes?: string | null },
  userId: string,
): Promise<{ id: string }> {
  const account = await db('finance.bank_account').where({ id: accountId }).first();
  if (!account) throw notFound('Bank account');

  const reconciliationDiff = Number(input.statementBalance) - Number(account.register_balance);

  const id = newId();
  await db('finance.bank_statement').insert({
    id,
    account_id: accountId,
    statement_date: input.statementDate,
    statement_balance: input.statementBalance,
    reconciliation_diff: reconciliationDiff.toFixed(2),
    notes: input.notes ?? null,
    created_by: userId,
  });

  // Keep register_balance in sync with the latest statement balance
  await db('finance.bank_account').where({ id: accountId }).update({
    register_balance: input.statementBalance,
    updated_by: userId,
    row_version: db.raw('row_version + 1'),
  });

  return { id };
}

// ── Investments ────────────────────────────────────────────────────────────

export async function listInvestments(db: Db, ctx: Ctx): Promise<InvestmentRow[]> {
  const q = db('finance.investment as inv')
    .leftJoin('core.org_unit as ou', 'ou.id', 'inv.owner_unit_id')
    .select('inv.*', 'ou.name as owner_unit_name')
    .orderBy('inv.maturity_date', 'asc');
  applyFinScope(q, ctx, 'inv.owner_unit_id');
  return q;
}

export async function getInvestment(db: Db, ctx: Ctx, id: string): Promise<InvestmentDetail> {
  const row = await db('finance.investment as inv')
    .leftJoin('core.org_unit as ou', 'ou.id', 'inv.owner_unit_id')
    .select('inv.*', 'ou.name as owner_unit_name')
    .where('inv.id', id)
    .first();
  if (!row) throw notFound('Investment');
  checkFinAccess(ctx, row.owner_unit_id);
  return row;
}

export async function createInvestment(db: Db, input: InvestmentInput, userId: string): Promise<{ id: string }> {
  // expected_interest = amount × rate_pct / 100 × days / 365
  const start = new Date(input.startDate);
  const maturity = new Date(input.maturityDate);
  const days = Math.round((maturity.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  if (days <= 0) throw badRequest('Maturity date must be after start date');
  const expectedInterest = (Number(input.amount) * Number(input.ratePct) / 100 * days / 365).toFixed(2);

  const id = newId();
  await db('finance.investment').insert({
    id,
    investment_type: input.investmentType,
    institution: input.institution,
    amount: input.amount,
    rate_pct: input.ratePct,
    start_date: input.startDate,
    maturity_date: input.maturityDate,
    expected_interest: expectedInterest,
    owner_unit_id: input.ownerUnitId ?? null,
    notes: input.notes ?? null,
    created_by: userId,
    updated_by: userId,
  });
  return { id };
}

export async function matureInvestment(
  db: Db,
  id: string,
  input: { actualInterest: number; notes?: string | null },
  userId: string,
): Promise<void> {
  const row = await db('finance.investment').where({ id }).first();
  if (!row) throw notFound('Investment');
  if (row.state !== 'active') throw invalidState('Only active investments can be matured');

  await db('finance.investment').where({ id }).update({
    state: 'matured',
    actual_interest: input.actualInterest,
    notes: input.notes ?? row.notes,
    updated_by: userId,
    row_version: db.raw('row_version + 1'),
  });
}

// ── Loans Receivable ───────────────────────────────────────────────────────

export async function listLoansReceivable(db: Db, ctx: Ctx): Promise<LoanReceivableRow[]> {
  const q = db('finance.loan_receivable as lr')
    .leftJoin('core.org_unit as ou', 'ou.id', 'lr.owner_unit_id')
    .select('lr.*', 'ou.name as owner_unit_name')
    .orderBy('lr.end_date', 'asc');
  applyFinScope(q, ctx, 'lr.owner_unit_id');
  return q;
}

export async function getLoanReceivable(db: Db, ctx: Ctx, id: string): Promise<LoanReceivableDetail> {
  const row = await db('finance.loan_receivable as lr')
    .leftJoin('core.org_unit as ou', 'ou.id', 'lr.owner_unit_id')
    .select('lr.*', 'ou.name as owner_unit_name')
    .where('lr.id', id)
    .first();
  if (!row) throw notFound('Loan receivable');
  checkFinAccess(ctx, row.owner_unit_id);
  const repayments = await db('finance.loan_receivable_repayment').where({ loan_id: id }).orderBy('repayment_date', 'asc');
  return { ...row, repayments };
}

export async function createLoanReceivable(db: Db, input: LoanReceivableInput, userId: string): Promise<{ id: string }> {
  const id = newId();
  await db('finance.loan_receivable').insert({
    id,
    borrower_name: input.borrowerName,
    loan_ref: input.loanRef ?? null,
    amount: input.amount,
    rate_pct: input.ratePct,
    start_date: input.startDate,
    end_date: input.endDate ?? null,
    owner_unit_id: input.ownerUnitId ?? null,
    notes: input.notes ?? null,
    created_by: userId,
    updated_by: userId,
  });
  return { id };
}

export async function recordRepaymentReceivable(
  db: Db,
  loanId: string,
  input: { amount: number; repaymentDate?: string; receiptRef?: string | null; notes?: string | null },
  ctx: Ctx,
): Promise<void> {
  await db.transaction(async (trx) => {
    const row = await trx('finance.loan_receivable').where({ id: loanId }).forUpdate().first();
    if (!row) throw notFound('Loan receivable');
    if (['fully_repaid', 'written_off'].includes(row.state)) throw invalidState('Cannot record repayment on this loan');

    const outstanding = Number(row.amount) - Number(row.total_repaid);
    if (input.amount > outstanding) {
      throw badRequest(`Repayment amount (${input.amount}) exceeds outstanding balance (${outstanding.toFixed(2)})`);
    }

    const repayment = {
      id: newId(),
      loan_id: loanId,
      repayment_date: input.repaymentDate ?? undefined,
      amount: input.amount,
      receipt_ref: input.receiptRef ?? null,
      notes: input.notes ?? null,
      created_by: ctx.user.id,
    };
    await trx('finance.loan_receivable_repayment').insert(repayment);
    await audit(trx, ctx, { action: 'create', objectType: 'loan_receivable_repayment', objectId: repayment.id, after: repayment });

    const newTotalRepaid = Number(row.total_repaid) + Number(input.amount);
    await trx('finance.loan_receivable').where({ id: loanId }).update({
      total_repaid: newTotalRepaid,
      state: newTotalRepaid >= Number(row.amount) ? 'fully_repaid' : row.state,
      updated_by: ctx.user.id,
      row_version: trx.raw('row_version + 1'),
    });
  });
}

// ── Loans Payable ──────────────────────────────────────────────────────────

export async function listLoansPayable(db: Db, ctx: Ctx): Promise<LoanPayableRow[]> {
  const q = db('finance.loan_payable as lp')
    .leftJoin('core.org_unit as ou', 'ou.id', 'lp.owner_unit_id')
    .select('lp.*', 'ou.name as owner_unit_name')
    .orderBy('lp.end_date', 'asc');
  applyFinScope(q, ctx, 'lp.owner_unit_id');
  return q;
}

export async function getLoanPayable(db: Db, ctx: Ctx, id: string): Promise<LoanPayableDetail> {
  const row = await db('finance.loan_payable as lp')
    .leftJoin('core.org_unit as ou', 'ou.id', 'lp.owner_unit_id')
    .select('lp.*', 'ou.name as owner_unit_name')
    .where('lp.id', id)
    .first();
  if (!row) throw notFound('Loan payable');
  checkFinAccess(ctx, row.owner_unit_id);
  const repayments = await db('finance.loan_payable_repayment').where({ loan_id: id }).orderBy('repayment_date', 'asc');
  return { ...row, repayments };
}

export async function createLoanPayable(db: Db, input: LoanPayableInput, userId: string): Promise<{ id: string }> {
  const id = newId();
  await db('finance.loan_payable').insert({
    id,
    lender_name: input.lenderName,
    loan_ref: input.loanRef ?? null,
    amount: input.amount,
    rate_pct: input.ratePct,
    start_date: input.startDate,
    end_date: input.endDate ?? null,
    owner_unit_id: input.ownerUnitId ?? null,
    notes: input.notes ?? null,
    created_by: userId,
    updated_by: userId,
  });
  return { id };
}

export async function recordRepaymentPayable(
  db: Db,
  loanId: string,
  input: { amount: number; repaymentDate?: string; paymentRef?: string | null; notes?: string | null },
  ctx: Ctx,
): Promise<void> {
  await db.transaction(async (trx) => {
    const row = await trx('finance.loan_payable').where({ id: loanId }).forUpdate().first();
    if (!row) throw notFound('Loan payable');
    if (['fully_repaid', 'defaulted'].includes(row.state)) throw invalidState('Cannot record repayment on this loan');

    const outstanding = Number(row.amount) - Number(row.total_repaid);
    if (input.amount > outstanding) {
      throw badRequest(`Repayment amount (${input.amount}) exceeds outstanding balance (${outstanding.toFixed(2)})`);
    }

    const repayment = {
      id: newId(),
      loan_id: loanId,
      repayment_date: input.repaymentDate ?? undefined,
      amount: input.amount,
      payment_ref: input.paymentRef ?? null,
      notes: input.notes ?? null,
      created_by: ctx.user.id,
    };
    await trx('finance.loan_payable_repayment').insert(repayment);
    await audit(trx, ctx, { action: 'create', objectType: 'loan_payable_repayment', objectId: repayment.id, after: repayment });

    const newTotalRepaid = Number(row.total_repaid) + Number(input.amount);
    await trx('finance.loan_payable').where({ id: loanId }).update({
      total_repaid: newTotalRepaid,
      state: newTotalRepaid >= Number(row.amount) ? 'fully_repaid' : row.state,
      updated_by: ctx.user.id,
      row_version: trx.raw('row_version + 1'),
    });
  });
}

// ── Pensions ───────────────────────────────────────────────────────────────

export async function listPensions(db: Db, ctx: Ctx): Promise<PensionRow[]> {
  const q = db('finance.pension as pen')
    .leftJoin('core.org_unit as ou', 'ou.id', 'pen.owner_unit_id')
    .select('pen.*', 'ou.name as owner_unit_name')
    .orderBy('pen.staff_name', 'asc');
  applyFinScope(q, ctx, 'pen.owner_unit_id');
  return q;
}

export async function getPension(db: Db, ctx: Ctx, id: string): Promise<PensionDetail> {
  const row = await db('finance.pension as pen')
    .leftJoin('core.org_unit as ou', 'ou.id', 'pen.owner_unit_id')
    .select('pen.*', 'ou.name as owner_unit_name')
    .where('pen.id', id)
    .first();
  if (!row) throw notFound('Pension');
  checkFinAccess(ctx, row.owner_unit_id);
  const payments = await db('finance.pension_payment').where({ pension_id: id }).orderBy('payment_date', 'asc');
  return { ...row, payments };
}

export async function createPension(db: Db, input: PensionInput, userId: string): Promise<{ id: string }> {
  const id = newId();
  await db('finance.pension').insert({
    id,
    staff_name: input.staffName,
    staff_no: input.staffNo ?? null,
    id_no: input.idNo ?? null,
    monthly_pension: input.monthlyPension,
    owner_unit_id: input.ownerUnitId ?? null,
    notes: input.notes ?? null,
    created_by: userId,
    updated_by: userId,
  });
  return { id };
}

export async function recordPensionPayment(
  db: Db,
  pensionId: string,
  input: { amount: number; paymentDate?: string; periodMonth?: string | null; paymentRef?: string | null; notes?: string | null },
  ctx: Ctx,
): Promise<void> {
  await db.transaction(async (trx) => {
    const row = await trx('finance.pension').where({ id: pensionId }).forUpdate().first();
    if (!row) throw notFound('Pension');
    if (['deceased', 'closed'].includes(row.state)) throw invalidState('Cannot record payment for a closed pension');

    // One payment covers one month: it cannot be more than the monthly pension.
    if (input.amount > Number(row.monthly_pension)) {
      throw badRequest(`Payment amount (${input.amount}) exceeds the monthly pension (${Number(row.monthly_pension).toFixed(2)})`);
    }

    const payment = {
      id: newId(),
      pension_id: pensionId,
      payment_date: input.paymentDate ?? undefined,
      amount: input.amount,
      period_month: input.periodMonth ?? null,
      payment_ref: input.paymentRef ?? null,
      notes: input.notes ?? null,
      created_by: ctx.user.id,
    };
    await trx('finance.pension_payment').insert(payment);
    await audit(trx, ctx, { action: 'create', objectType: 'pension_payment', objectId: payment.id, after: payment });

    await trx('finance.pension').where({ id: pensionId }).update({
      total_paid: Number(row.total_paid) + Number(input.amount),
      updated_by: ctx.user.id,
      row_version: trx.raw('row_version + 1'),
    });
  });
}

// ── Contingent Liabilities ─────────────────────────────────────────────────

export async function listContingentLiabilities(db: Db, ctx: Ctx): Promise<ContingentRow[]> {
  const q = db('finance.contingent_liability as cl')
    .leftJoin('core.org_unit as ou', 'ou.id', 'cl.owner_unit_id')
    .select('cl.*', 'ou.name as owner_unit_name')
    .orderBy([{ column: 'cl.probability', order: 'desc' }, { column: 'cl.expected_payment_date', order: 'asc' }]);
  applyFinScope(q, ctx, 'cl.owner_unit_id');
  return q;
}

export async function getContingentLiability(db: Db, ctx: Ctx, id: string): Promise<ContingentRow & { owner_unit_name?: string }> {
  const row = await db('finance.contingent_liability as cl')
    .leftJoin('core.org_unit as ou', 'ou.id', 'cl.owner_unit_id')
    .where('cl.id', id)
    .select('cl.*', 'ou.name as owner_unit_name')
    .first();
  if (!row) throw notFound('Contingent liability');
  checkFinAccess(ctx, row.owner_unit_id);
  return row as ContingentRow & { owner_unit_name?: string };
}

export async function createContingentLiability(db: Db, input: ContingentInput, userId: string): Promise<{ id: string }> {
  const id = newId();
  await db('finance.contingent_liability').insert({
    id,
    description: input.description,
    counterparty: input.counterparty ?? null,
    estimated_amount: input.estimatedAmount,
    probability: input.probability ?? 'possible',
    expected_payment_date: input.expectedPaymentDate ?? null,
    owner_unit_id: input.ownerUnitId ?? null,
    notes: input.notes ?? null,
    created_by: userId,
    updated_by: userId,
  });
  return { id };
}

export async function updateContingentLiability(
  db: Db,
  id: string,
  input: Partial<ContingentInput>,
  userId: string,
): Promise<void> {
  const row = await db('finance.contingent_liability').where({ id }).first();
  if (!row) throw notFound('Contingent liability');
  if (['closed', 'lapsed'].includes(row.state)) throw invalidState('Cannot update a closed or lapsed contingent liability');

  await db('finance.contingent_liability').where({ id }).update({
    ...(input.description !== undefined && { description: input.description }),
    ...(input.counterparty !== undefined && { counterparty: input.counterparty ?? null }),
    ...(input.estimatedAmount !== undefined && { estimated_amount: input.estimatedAmount }),
    ...(input.probability !== undefined && { probability: input.probability }),
    ...(input.expectedPaymentDate !== undefined && { expected_payment_date: input.expectedPaymentDate ?? null }),
    ...(input.ownerUnitId !== undefined && { owner_unit_id: input.ownerUnitId ?? null }),
    ...(input.notes !== undefined && { notes: input.notes ?? null }),
    updated_by: userId,
    row_version: db.raw('row_version + 1'),
  });
}

export async function crystallise(db: Db, id: string, userId: string): Promise<void> {
  const row = await db('finance.contingent_liability').where({ id }).first();
  if (!row) throw notFound('Contingent liability');
  if (row.state !== 'open') throw invalidState('Only open contingent liabilities can be crystallised');

  await db('finance.contingent_liability').where({ id }).update({
    state: 'crystallised',
    updated_by: userId,
    row_version: db.raw('row_version + 1'),
  });

  // Auto-create a payable so the liability flows into accounts payable
  await createPayable(
    db,
    {
      supplierName: (row.counterparty as string | null) || (row.description as string),
      invoiceRef: `CL-${id.slice(0, 8).toUpperCase()}`,
      amount: Number(row.estimated_amount),
      ownerUnitId: (row.owner_unit_id as string | null) ?? null,
      notes: `Auto-created from crystallised contingent liability`,
    },
    userId,
  );
}

// ── Accruals ───────────────────────────────────────────────────────────────

export async function getAccrual(db: Db, ctx: Ctx, id: string): Promise<AccrualRow & { owner_unit_name?: string }> {
  const row = await db('finance.accrual as a')
    .leftJoin('core.org_unit as ou', 'ou.id', 'a.owner_unit_id')
    .where('a.id', id)
    .select('a.*', 'ou.name as owner_unit_name')
    .first();
  if (!row) throw notFound('Accrual');
  checkFinAccess(ctx, row.owner_unit_id);
  return row as AccrualRow & { owner_unit_name?: string };
}

export async function listAccruals(db: Db, ctx: Ctx): Promise<AccrualRow[]> {
  const q = db('finance.accrual as a')
    .leftJoin('core.org_unit as ou', 'ou.id', 'a.owner_unit_id')
    .select('a.*', 'ou.name as owner_unit_name')
    .orderBy('a.due_date', 'asc');
  applyFinScope(q, ctx, 'a.owner_unit_id');
  return q;
}

export async function createAccrual(db: Db, input: AccrualInput, userId: string): Promise<{ id: string }> {
  const id = newId();
  await db('finance.accrual').insert({
    id,
    description: input.description,
    amount: input.amount,
    due_date: input.dueDate ?? null,
    owner_unit_id: input.ownerUnitId ?? null,
    notes: input.notes ?? null,
    created_by: userId,
    updated_by: userId,
  });
  return { id };
}

export async function recordUtilisation(
  db: Db,
  id: string,
  input: { amount: number; notes?: string | null },
  ctx: Ctx,
): Promise<void> {
  await db.transaction(async (trx) => {
    const row = await trx('finance.accrual').where({ id }).forUpdate().first();
    if (!row) throw notFound('Accrual');
    if (['utilised', 'cancelled'].includes(row.state)) throw invalidState('Cannot record utilisation on this accrual');

    const newUtilised = Number(row.utilised_amount) + Number(input.amount);
    const totalAmount = Number(row.amount);
    if (newUtilised > totalAmount) {
      throw badRequest(`Utilisation of ${newUtilised} would exceed the accrual amount of ${totalAmount}`);
    }

    const after = {
      utilised_amount: newUtilised,
      state: newUtilised >= totalAmount ? 'utilised' : newUtilised > 0 ? 'partial' : 'open',
      ...(input.notes !== undefined && { notes: input.notes ?? row.notes }),
      updated_by: ctx.user.id,
      row_version: trx.raw('row_version + 1'),
    };
    await trx('finance.accrual').where({ id }).update(after);
    await audit(trx, ctx, { action: 'update', objectType: 'accrual', objectId: id, before: row, after });
  });
}

export async function reverseAccrual(db: Db, id: string, userId: string): Promise<void> {
  const row = await db('finance.accrual').where({ id }).first();
  if (!row) throw notFound('Accrual');
  if (['reversed', 'cancelled'].includes(row.state)) throw invalidState('Accrual has already been reversed or cancelled');

  await db('finance.accrual').where({ id }).update({
    state: 'reversed',
    updated_by: userId,
    row_version: db.raw('row_version + 1'),
  });
}
