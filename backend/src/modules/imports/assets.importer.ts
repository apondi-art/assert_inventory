import { registerImporter } from './registry.js';
import { createRegistration, ASSET_CLASSES } from '../assets/assets.service.js';

const ASSET_CLASS_VALUES = [...ASSET_CLASSES] as string[];

/**
 * Bulk importer for the county fixed-asset register.
 * Uses docType 'OPN' (opening balance) — appropriate for bringing in existing assets at go-live.
 * Each row creates a registration in draft state; it flows through the normal approval workflow
 * before the asset receives its permanent code.
 */
export function registerAssetImporters(): void {
  registerImporter({
    register: 'ASSET_OPN',
    label: 'Asset opening balances',
    module: 'assets',
    sheetNames: ['Assets', 'Fixed Assets', 'Asset Register', 'FA Register', 'Opening Balances'],
    permission: 'assets.registration.create',
    columns: [
      { key: 'class_code', label: 'Asset class', aliases: ['Class', 'Class code', 'FA class', 'Category'], type: 'enum', enumValues: ASSET_CLASS_VALUES, required: true },
      { key: 'description', label: 'Description', aliases: ['Asset description', 'Item', 'Name', 'Asset name'], type: 'text', required: true },
      { key: 'acquisition_cost', label: 'Cost (KES)', aliases: ['Acquisition cost', 'Original cost', 'Cost price', 'Purchase price', 'Value'], type: 'money', required: true },
      { key: 'acquisition_date', label: 'Acquisition date', aliases: ['Date acquired', 'Purchase date', 'Date purchased', 'Date of purchase'], type: 'date' },
      { key: 'serial_no', label: 'Serial / reg. no.', aliases: ['Serial no', 'Serial number', 'Registration no', 'Reg no', 'Chassis no', 'LR no'], type: 'text', unique: true },
      { key: 'make', label: 'Make', aliases: ['Manufacturer', 'Brand'], type: 'text' },
      { key: 'model', label: 'Model', aliases: ['Model no', 'Model number', 'Type'], type: 'text' },
      { key: 'year_of_purchase', label: 'Year', aliases: ['Year of purchase', 'Year of manufacture', 'Year manufactured'], type: 'number' },
      { key: 'owner_dept_code', label: 'Department code', aliases: ['Department', 'Dept', 'Dept code', 'Owner dept', 'Owning dept'], type: 'text', required: true },
      { key: 'nbv', label: 'NBV (KES)', aliases: ['Net book value', 'Book value', 'Written down value', 'WDV', 'Current value'], type: 'money', computed: true },
      { key: 'accumulated_dep', label: 'Accumulated dep. (KES)', aliases: ['Accumulated depreciation', 'Accum dep', 'Total depreciation'], type: 'money', computed: true },
      { key: 'notes', label: 'Notes', aliases: ['Remarks', 'Comments', 'Notes / remarks'], type: 'text' },
    ],

    departmentOf(row) {
      return (row.owner_dept_code as string | null) ?? null;
    },

    async validateRow(trx, row) {
      const issues = [];

      // Description must have substance
      const desc = String(row.description ?? '').trim();
      if (desc.length < 2) issues.push({ col: 'Description', severity: 'error' as const, message: 'Description is too short (minimum 2 characters)' });

      // Cost must be non-negative
      if (row.acquisition_cost != null && Number(row.acquisition_cost) < 0) {
        issues.push({ col: 'Cost (KES)', severity: 'error' as const, message: 'Cost cannot be negative' });
      }

      // Resolve department code to org_unit id
      const deptCode = String(row.owner_dept_code ?? '').trim().toUpperCase();
      if (deptCode) {
        const unit = await trx('core.org_unit').whereRaw('UPPER(code) = ?', [deptCode]).first('id');
        if (!unit) issues.push({ col: 'Department code', severity: 'error' as const, message: `Department "${deptCode}" not found in the organisation chart` });
      }

      return issues;
    },

    async toDraft(trx, row, env) {
      // Resolve department
      const deptCode = String(row.owner_dept_code ?? '').trim().toUpperCase();
      const unit = await trx('core.org_unit').whereRaw('UPPER(code) = ?', [deptCode]).first('id');
      if (!unit) throw new Error(`Department "${deptCode}" not found`);

      const reg = await createRegistration(trx, env.ctx, {
        docType: 'OPN',
        ownerUnitId: unit.id as string,
        classCode: String(row.class_code),
        description: String(row.description).trim(),
        acquisitionCost: String(row.acquisition_cost ?? '0'),
        acquisitionDate: row.acquisition_date ? String(row.acquisition_date) : null,
        serialNo: row.serial_no ? String(row.serial_no) : null,
        make: row.make ? String(row.make) : null,
        model: row.model ? String(row.model) : null,
        yearOfPurchase: row.year_of_purchase ? Number(row.year_of_purchase) : null,
        notes: row.notes ? String(row.notes) : `Imported from batch ${env.batch.batchNo}`,
      });

      return reg.id as string;
    },

    async cancel(trx, ids) {
      await trx('assets.registration').whereIn('id', ids).where('state', 'draft').update({ state: 'cancelled' });
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Asset class', 'Yes', `One of: ${ASSET_CLASS_VALUES.join(', ')}`],
      ['Description', 'Yes', 'Full descriptive name of the asset'],
      ['Cost (KES)', 'Yes', 'Original acquisition cost in Kenya Shillings'],
      ['Acquisition date', 'No', 'Format: DD/MM/YYYY or YYYY-MM-DD'],
      ['Serial / reg. no.', 'No', 'Must be unique across the entire file'],
      ['Make', 'No', 'Manufacturer / brand name'],
      ['Model', 'No', 'Model number or model name'],
      ['Year', 'No', 'Year of manufacture or purchase (e.g. 2019)'],
      ['Department code', 'Yes', 'The org-unit code of the owning department (e.g. FIN, HLT-GEN)'],
      ['NBV (KES)', 'No', 'Calculated by the system — will warn if different from your figure'],
      ['Accumulated dep. (KES)', 'No', 'Calculated by the system — will warn if different'],
      ['Notes', 'No', 'Any additional remarks'],
    ],
  });
}
