import { registerImporter } from './registry.js';
import { createImprest, createPayable, createReceivable } from '../finance_registers/finance.service.js';
import { invalidState } from '../../platform/errors.js';

/**
 * Bulk importers for the finance registers module.
 *
 *   IMPREST    — staff cash advances / accountability imprests
 *   PAYABLE    — supplier invoices / accounts payable
 *   RECEIVABLE — debtor invoices / accounts receivable
 */
export function registerFinanceImporters(): void {
  // ── 1. Imprests ──────────────────────────────────────────────────────────

  registerImporter({
    register: 'IMPREST',
    label: 'Imprests',
    module: 'finance_registers',
    sheetNames: ['Imprests', 'Imprest Register', 'Cash Advances', 'Staff Imprests'],
    permission: 'registers.financial.create',

    columns: [
      { key: 'staff_name', label: 'Staff name', aliases: ['Name', 'Staff name', 'Employee name', 'Officer'], type: 'text', required: true },
      { key: 'staff_no', label: 'Staff no.', aliases: ['Staff no', 'Employee no', 'Payroll no', 'Staff number'], type: 'text' },
      { key: 'amount', label: 'Amount (KES)', aliases: ['Amount', 'Imprest amount', 'Advance amount', 'Value'], type: 'money', required: true },
      { key: 'purpose', label: 'Purpose', aliases: ['Purpose', 'Reason', 'Description', 'For'], type: 'text', required: true },
      { key: 'issued_on', label: 'Issued on', aliases: ['Issue date', 'Date issued', 'Issued on', 'Date'], type: 'date' },
      { key: 'due_by', label: 'Due by', aliases: ['Due date', 'Return date', 'Due by', 'Surrender by'], type: 'date', required: true },
      { key: 'dept_code', label: 'Department code', aliases: ['Department', 'Dept', 'Dept code', 'Department code'], type: 'text' },
      { key: 'warrant_no', label: 'Warrant no.', aliases: ['Warrant', 'Warrant no', 'Warrant number'], type: 'text' },
      { key: 'notes', label: 'Notes', aliases: ['Remarks', 'Comments', 'Notes'], type: 'text' },
    ],

    departmentOf(row) {
      return (row.dept_code as string | null) ?? null;
    },

    async validateRow(trx, row) {
      const issues = [];

      if (String(row.staff_name ?? '').trim().length < 2) {
        issues.push({ col: 'Staff name', severity: 'error' as const, message: 'Staff name is too short (minimum 2 characters)' });
      }

      const amount = Number(row.amount ?? 0);
      if (amount <= 0) {
        issues.push({ col: 'Amount (KES)', severity: 'error' as const, message: 'Amount must be greater than zero' });
      }

      if (String(row.purpose ?? '').trim().length < 2) {
        issues.push({ col: 'Purpose', severity: 'error' as const, message: 'Purpose is too short (minimum 2 characters)' });
      }

      const deptCode = row.dept_code ? String(row.dept_code).trim().toUpperCase() : null;
      if (deptCode) {
        const unit = await trx('core.org_unit').whereRaw('UPPER(code) = ?', [deptCode]).first('id');
        if (!unit) {
          issues.push({ col: 'Department code', severity: 'error' as const, message: `Department "${deptCode}" not found in the organisation chart` });
        }
      }

      return issues;
    },

    async toDraft(trx, row, env) {
      const deptCode = row.dept_code ? String(row.dept_code).trim().toUpperCase() : null;
      let ownerUnitId: string | null = null;
      if (deptCode) {
        const unit = await trx('core.org_unit').whereRaw('UPPER(code) = ?', [deptCode]).first('id');
        if (!unit) throw new Error(`Department "${deptCode}" not found`);
        ownerUnitId = unit.id as string;
      }

      const imprest = await createImprest(
        trx as never,
        {
          staffName: String(row.staff_name).trim(),
          staffNo: row.staff_no ? String(row.staff_no).trim() : null,
          amount: Number(row.amount),
          purpose: String(row.purpose).trim(),
          issuedOn: row.issued_on ? String(row.issued_on) : undefined,
          dueBy: String(row.due_by),
          ownerUnitId,
          warrantNo: row.warrant_no ? String(row.warrant_no).trim() : null,
          notes: row.notes ? String(row.notes).trim() : `Imported from batch ${env.batch.batchNo}`,
        },
        env.ctx.user.id,
      );
      return imprest.id as string;
    },

    async cancel(trx, ids) {
      const progressed = await trx('finance.imprest').whereIn('id', ids).whereNot('state', 'outstanding').count('id as n').first();
      if (Number(progressed?.n ?? 0) > 0) throw invalidState('Cannot cancel: some imprest records have already been processed');
      await trx('finance.imprest').whereIn('id', ids).update({ state: 'cancelled' });
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Staff name', 'Yes', 'Full name of the staff member receiving the imprest'],
      ['Staff no.', 'No', 'Payroll or staff number'],
      ['Amount (KES)', 'Yes', 'Imprest amount in Kenya Shillings (must be positive)'],
      ['Purpose', 'Yes', 'Purpose or reason for the imprest'],
      ['Issued on', 'No', 'Date imprest was issued (YYYY-MM-DD, defaults to today)'],
      ['Due by', 'Yes', 'Date by which the imprest must be surrendered (YYYY-MM-DD)'],
      ['Department code', 'No', 'Org-unit code of the responsible department (e.g. FIN, HLT-GEN)'],
      ['Warrant no.', 'No', 'Treasury warrant reference if applicable'],
      ['Notes', 'No', 'Any additional remarks'],
    ],
  });

  // ── 2. Payables ──────────────────────────────────────────────────────────

  registerImporter({
    register: 'PAYABLE',
    label: 'Payables (supplier invoices)',
    module: 'finance_registers',
    sheetNames: ['Payables', 'Accounts Payable', 'Supplier Invoices', 'Creditors', 'AP Register'],
    permission: 'registers.financial.create',

    columns: [
      { key: 'supplier_name', label: 'Supplier name', aliases: ['Supplier', 'Vendor', 'Supplier name', 'Creditor'], type: 'text', required: true },
      { key: 'invoice_ref', label: 'Invoice ref.', aliases: ['Invoice', 'Invoice ref', 'Invoice no', 'Invoice number', 'Ref'], type: 'text' },
      { key: 'invoice_date', label: 'Invoice date', aliases: ['Invoice date', 'Date', 'Date of invoice'], type: 'date' },
      { key: 'due_date', label: 'Due date', aliases: ['Due date', 'Payment due', 'Due by', 'Pay by'], type: 'date' },
      { key: 'amount', label: 'Amount (KES)', aliases: ['Amount', 'Invoice amount', 'Value', 'Total'], type: 'money', required: true },
      { key: 'dept_code', label: 'Department code', aliases: ['Department', 'Dept', 'Dept code', 'Department code'], type: 'text' },
      { key: 'notes', label: 'Notes', aliases: ['Remarks', 'Comments', 'Notes'], type: 'text' },
    ],

    departmentOf(row) {
      return (row.dept_code as string | null) ?? null;
    },

    async validateRow(trx, row) {
      const issues = [];

      if (String(row.supplier_name ?? '').trim().length < 2) {
        issues.push({ col: 'Supplier name', severity: 'error' as const, message: 'Supplier name is too short (minimum 2 characters)' });
      }

      const amount = Number(row.amount ?? 0);
      if (amount <= 0) {
        issues.push({ col: 'Amount (KES)', severity: 'error' as const, message: 'Amount must be greater than zero' });
      }

      const deptCode = row.dept_code ? String(row.dept_code).trim().toUpperCase() : null;
      if (deptCode) {
        const unit = await trx('core.org_unit').whereRaw('UPPER(code) = ?', [deptCode]).first('id');
        if (!unit) {
          issues.push({ col: 'Department code', severity: 'error' as const, message: `Department "${deptCode}" not found in the organisation chart` });
        }
      }

      return issues;
    },

    async toDraft(trx, row, env) {
      const deptCode = row.dept_code ? String(row.dept_code).trim().toUpperCase() : null;
      let ownerUnitId: string | null = null;
      if (deptCode) {
        const unit = await trx('core.org_unit').whereRaw('UPPER(code) = ?', [deptCode]).first('id');
        if (!unit) throw new Error(`Department "${deptCode}" not found`);
        ownerUnitId = unit.id as string;
      }

      const payable = await createPayable(
        trx as never,
        {
          supplierName: String(row.supplier_name).trim(),
          invoiceRef: row.invoice_ref ? String(row.invoice_ref).trim() : null,
          invoiceDate: row.invoice_date ? String(row.invoice_date) : null,
          dueDate: row.due_date ? String(row.due_date) : null,
          amount: Number(row.amount),
          ownerUnitId,
          notes: row.notes ? String(row.notes).trim() : `Imported from batch ${env.batch.batchNo}`,
        },
        env.ctx.user.id,
      );
      return payable.id as string;
    },

    async cancel(trx, ids) {
      const progressed = await trx('finance.payable').whereIn('id', ids).whereNot('state', 'open').count('id as n').first();
      if (Number(progressed?.n ?? 0) > 0) throw invalidState('Cannot cancel: some payable records have already been processed');
      await trx('finance.payable').whereIn('id', ids).update({ state: 'cancelled' });
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Supplier name', 'Yes', 'Name of the supplier or vendor'],
      ['Invoice ref.', 'No', 'Supplier invoice reference number'],
      ['Invoice date', 'No', 'Date on the invoice (YYYY-MM-DD)'],
      ['Due date', 'No', 'Payment due date (YYYY-MM-DD)'],
      ['Amount (KES)', 'Yes', 'Invoice total in Kenya Shillings (must be positive)'],
      ['Department code', 'No', 'Org-unit code of the responsible department (e.g. FIN, HLT-GEN)'],
      ['Notes', 'No', 'Any additional remarks'],
    ],
  });

  // ── 3. Receivables ───────────────────────────────────────────────────────

  registerImporter({
    register: 'RECEIVABLE',
    label: 'Receivables (debtor invoices)',
    module: 'finance_registers',
    sheetNames: ['Receivables', 'Accounts Receivable', 'Debtors', 'AR Register', 'Debtor Invoices'],
    permission: 'registers.financial.create',

    columns: [
      { key: 'debtor_name', label: 'Debtor name', aliases: ['Debtor', 'Customer', 'Debtor name', 'Client'], type: 'text', required: true },
      { key: 'invoice_ref', label: 'Invoice ref.', aliases: ['Invoice', 'Invoice ref', 'Invoice no', 'Invoice number', 'Ref'], type: 'text' },
      { key: 'invoice_date', label: 'Invoice date', aliases: ['Invoice date', 'Date', 'Date of invoice'], type: 'date' },
      { key: 'due_date', label: 'Due date', aliases: ['Due date', 'Payment due', 'Due by', 'Collect by'], type: 'date' },
      { key: 'amount', label: 'Amount (KES)', aliases: ['Amount', 'Invoice amount', 'Value', 'Total'], type: 'money', required: true },
      { key: 'dept_code', label: 'Department code', aliases: ['Department', 'Dept', 'Dept code', 'Department code'], type: 'text' },
      { key: 'notes', label: 'Notes', aliases: ['Remarks', 'Comments', 'Notes'], type: 'text' },
    ],

    departmentOf(row) {
      return (row.dept_code as string | null) ?? null;
    },

    async validateRow(trx, row) {
      const issues = [];

      if (String(row.debtor_name ?? '').trim().length < 2) {
        issues.push({ col: 'Debtor name', severity: 'error' as const, message: 'Debtor name is too short (minimum 2 characters)' });
      }

      const amount = Number(row.amount ?? 0);
      if (amount <= 0) {
        issues.push({ col: 'Amount (KES)', severity: 'error' as const, message: 'Amount must be greater than zero' });
      }

      const deptCode = row.dept_code ? String(row.dept_code).trim().toUpperCase() : null;
      if (deptCode) {
        const unit = await trx('core.org_unit').whereRaw('UPPER(code) = ?', [deptCode]).first('id');
        if (!unit) {
          issues.push({ col: 'Department code', severity: 'error' as const, message: `Department "${deptCode}" not found in the organisation chart` });
        }
      }

      return issues;
    },

    async toDraft(trx, row, env) {
      const deptCode = row.dept_code ? String(row.dept_code).trim().toUpperCase() : null;
      let ownerUnitId: string | null = null;
      if (deptCode) {
        const unit = await trx('core.org_unit').whereRaw('UPPER(code) = ?', [deptCode]).first('id');
        if (!unit) throw new Error(`Department "${deptCode}" not found`);
        ownerUnitId = unit.id as string;
      }

      const receivable = await createReceivable(
        trx as never,
        {
          debtorName: String(row.debtor_name).trim(),
          invoiceRef: row.invoice_ref ? String(row.invoice_ref).trim() : null,
          invoiceDate: row.invoice_date ? String(row.invoice_date) : null,
          dueDate: row.due_date ? String(row.due_date) : null,
          amount: Number(row.amount),
          ownerUnitId,
          notes: row.notes ? String(row.notes).trim() : `Imported from batch ${env.batch.batchNo}`,
        },
        env.ctx.user.id,
      );
      return receivable.id as string;
    },

    async cancel(trx, ids) {
      const progressed = await trx('finance.receivable').whereIn('id', ids).whereNot('state', 'open').count('id as n').first();
      if (Number(progressed?.n ?? 0) > 0) throw invalidState('Cannot cancel: some receivable records have already been processed');
      await trx('finance.receivable').whereIn('id', ids).update({ state: 'cancelled' });
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Debtor name', 'Yes', 'Name of the debtor or customer'],
      ['Invoice ref.', 'No', 'Invoice reference number'],
      ['Invoice date', 'No', 'Date on the invoice (YYYY-MM-DD)'],
      ['Due date', 'No', 'Collection due date (YYYY-MM-DD)'],
      ['Amount (KES)', 'Yes', 'Invoice total in Kenya Shillings (must be positive)'],
      ['Department code', 'No', 'Org-unit code of the responsible department (e.g. FIN, HLT-GEN)'],
      ['Notes', 'No', 'Any additional remarks'],
    ],
  });
}
