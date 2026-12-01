import { registerImporter } from './registry.js';
import { createGuarantee, createLitigation, createStockLoss } from '../legal_registers/legal.service.js';
import { invalidState } from '../../platform/errors.js';

const LOSS_TYPES = ['damage', 'expiry', 'theft', 'shortage', 'other'] as const;
const LITIGATION_STATUSES = ['active', 'settled', 'dismissed', 'won', 'lost', 'withdrawn'] as const;

/**
 * Bulk importers for the legal registers module.
 *
 *   GUARANTEE  — guarantees and indemnities
 *   LITIGATION — legal cases / court matters
 *   STOCK_LOSS — stock losses (damage, theft, expiry, shortage)
 */
export function registerLegalImporters(): void {
  // ── 1. Guarantees ────────────────────────────────────────────────────────

  registerImporter({
    register: 'GUARANTEE',
    label: 'Guarantees',
    module: 'legal_registers',
    sheetNames: ['Guarantees', 'Guarantee Register', 'Indemnities', 'Guarantees & Indemnities'],
    permission: 'registers.legal.create',

    columns: [
      { key: 'description', label: 'Description', aliases: ['Description', 'Details', 'Guarantee description'], type: 'text', required: true },
      { key: 'beneficiary_name', label: 'Beneficiary name', aliases: ['Beneficiary', 'Beneficiary name', 'In favour of'], type: 'text', required: true },
      { key: 'guarantee_ref', label: 'Guarantee ref.', aliases: ['Ref', 'Reference', 'Guarantee no', 'Guarantee ref'], type: 'text' },
      { key: 'amount', label: 'Amount (KES)', aliases: ['Amount', 'Guarantee amount', 'Value'], type: 'money', required: true },
      { key: 'rate_pct', label: 'Interest rate (%)', aliases: ['Rate', 'Rate %', 'Interest rate', 'Annual rate'], type: 'number' },
      { key: 'start_date', label: 'Start date', aliases: ['Start', 'Start date', 'From date', 'Issue date'], type: 'date', required: true },
      { key: 'expiry_date', label: 'Expiry date', aliases: ['Expiry', 'Expiry date', 'End date', 'To date'], type: 'date', required: true },
      { key: 'dept_code', label: 'Department code', aliases: ['Department', 'Dept', 'Dept code', 'Department code'], type: 'text' },
      { key: 'notes', label: 'Notes', aliases: ['Remarks', 'Comments', 'Notes'], type: 'text' },
    ],

    departmentOf(row) {
      return (row.dept_code as string | null) ?? null;
    },

    async validateRow(trx, row) {
      const issues = [];

      if (String(row.description ?? '').trim().length < 2) {
        issues.push({ col: 'Description', severity: 'error' as const, message: 'Description is too short (minimum 2 characters)' });
      }
      if (String(row.beneficiary_name ?? '').trim().length < 2) {
        issues.push({ col: 'Beneficiary name', severity: 'error' as const, message: 'Beneficiary name is too short (minimum 2 characters)' });
      }

      const amount = Number(row.amount ?? 0);
      if (amount <= 0) {
        issues.push({ col: 'Amount (KES)', severity: 'error' as const, message: 'Amount must be greater than zero' });
      }

      const ratePct = row.rate_pct != null ? Number(row.rate_pct) : null;
      if (ratePct != null && (ratePct < 0 || ratePct > 100)) {
        issues.push({ col: 'Interest rate (%)', severity: 'error' as const, message: 'Interest rate must be between 0 and 100' });
      }

      if (row.start_date && row.expiry_date && String(row.expiry_date) <= String(row.start_date)) {
        issues.push({ col: 'Expiry date', severity: 'error' as const, message: 'Expiry date must be after start date' });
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

      const guarantee = await createGuarantee(
        trx as never,
        {
          description: String(row.description).trim(),
          beneficiaryName: String(row.beneficiary_name).trim(),
          guaranteeRef: row.guarantee_ref ? String(row.guarantee_ref).trim() : null,
          amount: Number(row.amount),
          ratePct: row.rate_pct != null ? Number(row.rate_pct) : 0,
          startDate: String(row.start_date),
          expiryDate: String(row.expiry_date),
          ownerUnitId,
          notes: row.notes ? String(row.notes).trim() : `Imported from batch ${env.batch.batchNo}`,
        },
        env.ctx.user.id,
      );
      return guarantee.id as string;
    },

    async cancel(trx, ids) {
      const progressed = await trx('legal.guarantee').whereIn('id', ids).whereNot('state', 'active').count('id as n').first();
      if (Number(progressed?.n ?? 0) > 0) throw invalidState('Cannot cancel: some guarantee records have already been processed');
      await trx('legal.guarantee').whereIn('id', ids).update({ state: 'cancelled' });
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Description', 'Yes', 'Description of the guarantee or indemnity'],
      ['Beneficiary name', 'Yes', 'Name of the party in whose favour the guarantee is issued'],
      ['Guarantee ref.', 'No', 'Reference number on the guarantee document'],
      ['Amount (KES)', 'Yes', 'Guarantee amount in Kenya Shillings (must be positive)'],
      ['Interest rate (%)', 'No', 'Annual interest rate if applicable (e.g. 5.5 for 5.5%)'],
      ['Start date', 'Yes', 'Date guarantee comes into effect (YYYY-MM-DD)'],
      ['Expiry date', 'Yes', 'Date guarantee expires (YYYY-MM-DD, must be after start date)'],
      ['Department code', 'No', 'Org-unit code of the responsible department'],
      ['Notes', 'No', 'Any additional remarks'],
    ],
  });

  // ── 2. Litigation ────────────────────────────────────────────────────────

  registerImporter({
    register: 'LITIGATION',
    label: 'Litigation cases',
    module: 'legal_registers',
    sheetNames: ['Litigation', 'Legal Cases', 'Court Cases', 'Litigation Register'],
    permission: 'registers.legal.create',

    columns: [
      { key: 'case_ref', label: 'Case ref.', aliases: ['Case ref', 'Case no', 'Case number', 'Reference'], type: 'text', required: true, unique: true },
      { key: 'description', label: 'Description', aliases: ['Description', 'Case description', 'Matter', 'Subject'], type: 'text', required: true },
      { key: 'plaintiff', label: 'Plaintiff', aliases: ['Plaintiff', 'Claimant', 'Petitioner'], type: 'text', required: true },
      { key: 'defendant', label: 'Defendant', aliases: ['Defendant', 'Respondent'], type: 'text' },
      { key: 'claim_amount', label: 'Claim amount (KES)', aliases: ['Claim', 'Claim amount', 'Amount claimed', 'Value'], type: 'money', required: true },
      { key: 'next_hearing_date', label: 'Next hearing date', aliases: ['Hearing date', 'Next hearing', 'Next date'], type: 'date' },
      { key: 'status', label: 'Status', aliases: ['Status', 'Case status', 'State'], type: 'enum', enumValues: [...LITIGATION_STATUSES] },
      { key: 'dept_code', label: 'Department code', aliases: ['Department', 'Dept', 'Dept code', 'Department code'], type: 'text' },
      { key: 'notes', label: 'Notes', aliases: ['Remarks', 'Comments', 'Notes'], type: 'text' },
    ],

    departmentOf(row) {
      return (row.dept_code as string | null) ?? null;
    },

    async validateRow(trx, row) {
      const issues = [];

      const caseRef = String(row.case_ref ?? '').trim();
      if (caseRef && await trx('legal.litigation').whereRaw('UPPER(case_ref) = ?', [caseRef.toUpperCase()]).first('id')) {
        issues.push({ col: 'Case ref.', severity: 'error' as const, message: `Case reference "${caseRef}" already exists` });
      }
      if (String(row.description ?? '').trim().length < 2) {
        issues.push({ col: 'Description', severity: 'error' as const, message: 'Description is too short (minimum 2 characters)' });
      }
      if (String(row.plaintiff ?? '').trim().length < 2) {
        issues.push({ col: 'Plaintiff', severity: 'error' as const, message: 'Plaintiff name is too short (minimum 2 characters)' });
      }

      const claimAmount = Number(row.claim_amount ?? -1);
      if (claimAmount < 0) {
        issues.push({ col: 'Claim amount (KES)', severity: 'error' as const, message: 'Claim amount cannot be negative' });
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

      const litigation = await createLitigation(
        trx as never,
        {
          caseRef: String(row.case_ref).trim(),
          description: String(row.description).trim(),
          plaintiff: String(row.plaintiff).trim(),
          defendant: row.defendant ? String(row.defendant).trim() : undefined,
          claimAmount: Number(row.claim_amount),
          nextHearingDate: row.next_hearing_date ? String(row.next_hearing_date) : null,
          status: row.status ? String(row.status).trim().toLowerCase() : undefined,
          ownerUnitId,
          notes: row.notes ? String(row.notes).trim() : `Imported from batch ${env.batch.batchNo}`,
        },
        env.ctx.user.id,
      );
      return litigation.id as string;
    },

    async cancel(trx, ids) {
      // Litigation can be imported with any status, so compare each record's
      // current status against the status stored in the import row, not a
      // hardcoded initial value.
      const importedRows = await trx('imports.row')
        .whereIn('record_id', ids)
        .select('record_id', trx.raw(`data->>'status' as imported_status`));
      const importedStatus = new Map(
        importedRows.map((r) => [r.record_id as string, (r.imported_status as string | null) ?? 'active']),
      );
      const records = await trx('legal.litigation').whereIn('id', ids).select('id', 'status');
      const changed = records.filter((r) => r.status !== (importedStatus.get(r.id) ?? 'active'));
      if (changed.length > 0) throw invalidState('Cannot cancel: some litigation records have already been updated since import');
      await trx('legal.litigation').whereIn('id', ids).update({ status: 'withdrawn' });
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Case ref.', 'Yes', 'Unique court case reference number (e.g. ELC/123/2024)'],
      ['Description', 'Yes', 'Brief description of the matter'],
      ['Plaintiff', 'Yes', 'Name of the party who filed the case'],
      ['Defendant', 'No', 'Defaults to "County Government of Kisumu" if left blank'],
      ['Claim amount (KES)', 'Yes', 'Total amount claimed (0 or above)'],
      ['Next hearing date', 'No', 'Date of the next scheduled hearing (YYYY-MM-DD)'],
      ['Status', 'No', `Case status — one of: ${LITIGATION_STATUSES.join(', ')} (defaults to active)`],
      ['Department code', 'No', 'Org-unit code of the responsible department'],
      ['Notes', 'No', 'Any additional remarks'],
    ],
  });

  // ── 3. Stock Losses ──────────────────────────────────────────────────────

  registerImporter({
    register: 'STOCK_LOSS',
    label: 'Stock losses',
    module: 'legal_registers',
    sheetNames: ['Stock Losses', 'Stock Loss Register', 'Inventory Losses', 'Loss Register'],
    permission: 'registers.legal.create',

    columns: [
      { key: 'store_code', label: 'Store code', aliases: ['Store', 'Store code', 'Store no'], type: 'text', required: true },
      { key: 'variant_code', label: 'Variant code', aliases: ['Variant', 'SKU', 'Item variant', 'Variant code'], type: 'text', required: true },
      { key: 'loss_type', label: 'Loss type', aliases: ['Type', 'Loss type', 'Reason'], type: 'enum', enumValues: [...LOSS_TYPES], required: true },
      { key: 'quantity', label: 'Quantity', aliases: ['Qty', 'Quantity', 'Amount lost', 'Units lost'], type: 'number', required: true },
      { key: 'unit_cost', label: 'Unit cost (KES)', aliases: ['Unit cost', 'Cost per unit', 'Rate', 'Price'], type: 'money', required: true },
      { key: 'loss_date', label: 'Loss date', aliases: ['Date', 'Loss date', 'Date of loss', 'Incident date'], type: 'date' },
      { key: 'police_ref', label: 'Police ref.', aliases: ['Police', 'OB no', 'Police ref', 'Police report no'], type: 'text' },
      { key: 'dept_code', label: 'Department code', aliases: ['Department', 'Dept', 'Dept code', 'Department code'], type: 'text' },
      { key: 'notes', label: 'Notes', aliases: ['Remarks', 'Comments', 'Notes'], type: 'text' },
    ],

    departmentOf(row) {
      return (row.dept_code as string | null) ?? null;
    },

    async validateRow(trx, row) {
      const issues = [];

      const storeCode = String(row.store_code ?? '').trim().toUpperCase();
      if (storeCode) {
        const store = await trx('inventory.store').whereRaw('UPPER(code) = ?', [storeCode]).where({ active: true }).first('id');
        if (!store) {
          issues.push({ col: 'Store code', severity: 'error' as const, message: `Store "${storeCode}" not found` });
        }
      }

      const variantCode = String(row.variant_code ?? '').trim().toUpperCase();
      if (variantCode) {
        const variant = await trx('inventory.item_variant').whereRaw('UPPER(code) = ?', [variantCode]).where({ active: true }).first('id');
        if (!variant) {
          issues.push({ col: 'Variant code', severity: 'error' as const, message: `Item variant "${variantCode}" not found` });
        }
      }

      const qty = Number(row.quantity ?? 0);
      if (qty <= 0) {
        issues.push({ col: 'Quantity', severity: 'error' as const, message: 'Quantity must be greater than zero' });
      }

      const unitCost = Number(row.unit_cost ?? 0);
      if (unitCost < 0) {
        issues.push({ col: 'Unit cost (KES)', severity: 'error' as const, message: 'Unit cost cannot be negative' });
      }

      // Check that the quantity being written off does not exceed the stock on hand
      if (qty > 0 && storeCode && variantCode) {
        const store = await trx('inventory.store').whereRaw('UPPER(code) = ?', [storeCode]).first('id');
        const variant = await trx('inventory.item_variant').whereRaw('UPPER(code) = ?', [variantCode]).first('id');
        if (store && variant) {
          const bal = await trx('inventory.stock_balance')
            .where({ store_id: store.id, variant_id: variant.id })
            .first('quantity');
          const onHand = bal ? Number(bal.quantity) : 0;
          if (qty > onHand) {
            issues.push({
              col: 'Quantity',
              severity: 'error' as const,
              message: `Quantity (${qty}) exceeds stock on hand (${onHand})`,
            });
          }
        }
      }

      const lossType = String(row.loss_type ?? '').trim().toLowerCase();
      if (lossType === 'theft' && !row.police_ref) {
        issues.push({ col: 'Police ref.', severity: 'warning' as const, message: 'Police reference number is recommended for theft losses' });
      }

      return issues;
    },

    async toDraft(trx, row, env) {
      const storeCode = String(row.store_code).trim().toUpperCase();
      const store = await trx('inventory.store').whereRaw('UPPER(code) = ?', [storeCode]).where({ active: true }).first('id');
      if (!store) throw new Error(`Store "${storeCode}" not found`);

      const variantCode = String(row.variant_code).trim().toUpperCase();
      const variant = await trx('inventory.item_variant').whereRaw('UPPER(code) = ?', [variantCode]).where({ active: true }).first('id');
      if (!variant) throw new Error(`Item variant "${variantCode}" not found`);

      const deptCode = row.dept_code ? String(row.dept_code).trim().toUpperCase() : null;
      let ownerUnitId: string | null = null;
      if (deptCode) {
        const unit = await trx('core.org_unit').whereRaw('UPPER(code) = ?', [deptCode]).first('id');
        if (!unit) throw new Error(`Department "${deptCode}" not found`);
        ownerUnitId = unit.id as string;
      }

      const loss = await createStockLoss(
        trx as never,
        {
          storeId: store.id as string,
          variantId: variant.id as string,
          lossDate: row.loss_date ? String(row.loss_date) : undefined,
          lossType: String(row.loss_type).trim().toLowerCase(),
          quantity: Number(row.quantity),
          unitCost: row.unit_cost != null ? Number(row.unit_cost) : undefined,
          policeRef: row.police_ref ? String(row.police_ref).trim() : null,
          ownerUnitId,
          notes: row.notes ? String(row.notes).trim() : `Imported from batch ${env.batch.batchNo}`,
        },
        env.ctx.user.id,
      );
      return loss.id as string;
    },

    async cancel(trx, ids) {
      const progressed = await trx('legal.stock_loss').whereIn('id', ids).whereNot('state', 'pending').count('id as n').first();
      if (Number(progressed?.n ?? 0) > 0) throw invalidState('Cannot cancel: some stock loss records have already been approved or rejected');
      await trx('legal.stock_loss').whereIn('id', ids).update({ state: 'rejected' });
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Store code', 'Yes', 'Code of the store where loss occurred (e.g. MAIN, FIN-STORE)'],
      ['Variant code', 'Yes', 'SKU/variant code of the item lost (e.g. PEN-BIC-BLUE-10)'],
      ['Loss type', 'Yes', `One of: ${LOSS_TYPES.join(', ')}`],
      ['Quantity', 'Yes', 'Number of units lost (must be positive)'],
      ['Unit cost (KES)', 'Yes', 'Cost per unit at time of loss'],
      ['Loss date', 'No', 'Date the loss occurred (YYYY-MM-DD, defaults to today)'],
      ['Police ref.', 'No', 'Police OB number — recommended for theft losses'],
      ['Department code', 'No', 'Org-unit code of the responsible department'],
      ['Notes', 'No', 'Any additional remarks'],
    ],
  });
}
