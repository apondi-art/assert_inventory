import { registerImporter } from './registry.js';
import { createProject, addCost } from '../projects/projects.service.js';
import { invalidState } from '../../platform/errors.js';

const PROJECT_TYPES = ['road', 'building', 'borehole', 'bridge', 'other'] as const;

/**
 * Bulk importers for the projects module.
 *
 *   WIP_PROJECT — work-in-progress projects (roads, buildings, boreholes, bridges)
 *   WIP_COST    — cost lines / certificates for existing WIP projects
 */
export function registerProjectImporters(): void {
  // ── 1. WIP Projects ──────────────────────────────────────────────────────

  registerImporter({
    register: 'WIP_PROJECT',
    label: 'WIP projects',
    module: 'projects',
    sheetNames: ['WIP Projects', 'Projects', 'Capital Projects', 'Work in Progress', 'WIP Register'],
    permission: 'projects.wip.create',

    columns: [
      { key: 'name', label: 'Project name', aliases: ['Name', 'Project', 'Project name', 'Description'], type: 'text', required: true },
      { key: 'project_type', label: 'Project type', aliases: ['Type', 'Project type', 'Kind'], type: 'enum', enumValues: [...PROJECT_TYPES], required: true },
      { key: 'contractor_name', label: 'Contractor name', aliases: ['Contractor', 'Contractor name', 'Company'], type: 'text' },
      { key: 'contract_ref', label: 'Contract ref.', aliases: ['Contract', 'Contract ref', 'Contract no', 'Contract number'], type: 'text' },
      { key: 'contract_amount', label: 'Contract amount (KES)', aliases: ['Contract amount', 'Contract value', 'Value', 'Amount'], type: 'money' },
      { key: 'start_date', label: 'Start date', aliases: ['Start', 'Start date', 'Commencement date'], type: 'date' },
      { key: 'expected_completion_date', label: 'Expected completion', aliases: ['Completion date', 'Expected completion', 'End date', 'Due date'], type: 'date' },
      { key: 'location', label: 'Location', aliases: ['Location', 'Site', 'Address', 'Ward'], type: 'text' },
      { key: 'dept_code', label: 'Department code', aliases: ['Department', 'Dept', 'Dept code', 'Department code'], type: 'text' },
      { key: 'description', label: 'Description', aliases: ['Details', 'Remarks', 'Project details'], type: 'text' },
      { key: 'notes', label: 'Notes', aliases: ['Notes', 'Comments'], type: 'text' },
    ],

    departmentOf(row) {
      return (row.dept_code as string | null) ?? null;
    },

    async validateRow(trx, row) {
      const issues = [];

      if (String(row.name ?? '').trim().length < 2) {
        issues.push({ col: 'Project name', severity: 'error' as const, message: 'Project name is too short (minimum 2 characters)' });
      }

      const contractAmount = row.contract_amount != null ? Number(row.contract_amount) : null;
      if (contractAmount != null && contractAmount < 0) {
        issues.push({ col: 'Contract amount (KES)', severity: 'error' as const, message: 'Contract amount cannot be negative' });
      }

      if (row.start_date && row.expected_completion_date && String(row.expected_completion_date) <= String(row.start_date)) {
        issues.push({ col: 'Expected completion', severity: 'warning' as const, message: 'Expected completion date is before or on start date' });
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

      const project = await createProject(
        trx as never,
        {
          name: String(row.name).trim(),
          projectType: String(row.project_type).trim().toLowerCase() as typeof PROJECT_TYPES[number],
          ownerUnitId,
          location: row.location ? String(row.location).trim() : null,
          contractorName: row.contractor_name ? String(row.contractor_name).trim() : null,
          contractRef: row.contract_ref ? String(row.contract_ref).trim() : null,
          contractAmount: row.contract_amount != null ? Number(row.contract_amount) : 0,
          startDate: row.start_date ? String(row.start_date) : null,
          expectedCompletionDate: row.expected_completion_date ? String(row.expected_completion_date) : null,
          description: row.description ? String(row.description).trim() : null,
          notes: row.notes ? String(row.notes).trim() : `Imported from batch ${env.batch.batchNo}`,
        },
        env.ctx.user.id,
      );
      return project.id as string;
    },

    async cancel(trx, ids) {
      const progressed = await trx('projects.wip_project').whereIn('id', ids).whereNot('state', 'draft').count('id as n').first();
      if (Number(progressed?.n ?? 0) > 0) throw invalidState('Cannot cancel: some WIP project records have already been approved');
      await trx('projects.wip_project').whereIn('id', ids).update({ state: 'cancelled' });
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Project name', 'Yes', 'Full descriptive name of the project'],
      ['Project type', 'Yes', `One of: ${PROJECT_TYPES.join(', ')}`],
      ['Contractor name', 'No', 'Name of the contractor or implementing agency'],
      ['Contract ref.', 'No', 'Contract reference or tender number'],
      ['Contract amount (KES)', 'No', 'Total contract value in Kenya Shillings'],
      ['Start date', 'No', 'Date work commenced (YYYY-MM-DD)'],
      ['Expected completion', 'No', 'Target completion date (YYYY-MM-DD)'],
      ['Location', 'No', 'Physical location, ward or site description'],
      ['Department code', 'No', 'Org-unit code of the owning department'],
      ['Description', 'No', 'Additional project details'],
      ['Notes', 'No', 'Any additional remarks'],
    ],
  });

  // ── 2. WIP Project Costs ─────────────────────────────────────────────────

  registerImporter({
    register: 'WIP_COST',
    label: 'WIP project costs',
    module: 'projects',
    sheetNames: ['WIP Costs', 'Project Costs', 'Certificates', 'Cost Certificates'],
    permission: 'projects.wip.create',
    dependsOn: ['WIP_PROJECT'],

    columns: [
      { key: 'project_name', label: 'Project name', aliases: ['Project', 'Project name', 'WIP project'], type: 'text', required: true },
      { key: 'certificate_no', label: 'Certificate no.', aliases: ['Certificate', 'Cert no', 'Certificate no', 'IPC no'], type: 'text' },
      { key: 'cost_date', label: 'Cost date', aliases: ['Date', 'Cost date', 'Certificate date', 'Invoice date'], type: 'date' },
      { key: 'amount', label: 'Amount (KES)', aliases: ['Amount', 'Cost', 'Value', 'Certificate amount'], type: 'money', required: true },
      { key: 'description', label: 'Description', aliases: ['Description', 'Details', 'Particulars'], type: 'text', required: true },
      { key: 'notes', label: 'Notes', aliases: ['Remarks', 'Comments', 'Notes'], type: 'text' },
    ],

    async validateRow(trx, row, env) {
      const issues = [];

      const projectName = String(row.project_name ?? '').trim();
      if (projectName) {
        const inDb = await trx('projects.wip_project')
          .whereRaw('LOWER(name) = ?', [projectName.toLowerCase()])
          .whereNotIn('state', ['cancelled', 'written_off'])
          .first('id');
        const inBatch = env.batchValues.get('WIP_PROJECT.name')?.has(projectName.toLowerCase());
        if (!inDb && !inBatch) {
          issues.push({
            col: 'Project name',
            severity: 'error' as const,
            message: `Project "${projectName}" not found — add it in this file's WIP_PROJECT sheet or create it first`,
          });
        }
      }

      const amount = Number(row.amount ?? 0);
      if (amount <= 0) {
        issues.push({ col: 'Amount (KES)', severity: 'error' as const, message: 'Amount must be greater than zero' });
      }

      if (String(row.description ?? '').trim().length < 2) {
        issues.push({ col: 'Description', severity: 'error' as const, message: 'Description is too short (minimum 2 characters)' });
      }

      return issues;
    },

    async toDraft(trx, row, env) {
      const projectName = String(row.project_name).trim();
      const project = await trx('projects.wip_project')
        .whereRaw('LOWER(name) = ?', [projectName.toLowerCase()])
        .whereNotIn('state', ['cancelled', 'written_off'])
        .first('id');
      if (!project) throw new Error(`Project "${projectName}" not found`);

      const cost = await addCost(
        trx as never,
        project.id as string,
        {
          certificateNo: row.certificate_no ? String(row.certificate_no).trim() : null,
          costDate: row.cost_date ? String(row.cost_date) : undefined,
          amount: Number(row.amount),
          description: String(row.description).trim(),
          notes: row.notes ? String(row.notes).trim() : `Imported from batch ${env.batch.batchNo}`,
        },
        env.ctx.user.id,
      );
      return cost.id as string;
    },

    async cancel(trx, ids) {
      const progressed = await trx('projects.wip_cost').whereIn('id', ids).whereNot('state', 'draft').count('id as n').first();
      if (Number(progressed?.n ?? 0) > 0) throw invalidState('Cannot cancel: some WIP cost records have already been approved');
      await trx('projects.wip_cost').whereIn('id', ids).update({ state: 'cancelled' });
    },

    readme: () => [
      ['Column', 'Required', 'Notes'],
      ['Project name', 'Yes', 'Must exactly match a name in the WIP_PROJECT sheet or an existing project'],
      ['Certificate no.', 'No', 'Interim payment certificate (IPC) or invoice number'],
      ['Cost date', 'No', 'Date the cost was incurred (YYYY-MM-DD, defaults to today)'],
      ['Amount (KES)', 'Yes', 'Cost amount in Kenya Shillings (must be positive)'],
      ['Description', 'Yes', 'Description of the cost (e.g. IPC No. 3 — Earthworks)'],
      ['Notes', 'No', 'Any additional remarks'],
    ],
  });
}
