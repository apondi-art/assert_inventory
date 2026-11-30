import { registerDataset, deptScope } from '../reporting/datasets.js';

/** Reporting datasets for the projects module. */
export function registerProjectDatasets(): void {

  // ── WIP projects register ──────────────────────────────────────────────────
  registerDataset({
    key: 'wip_projects',
    label: 'WIP projects register',
    module: 'projects',
    description: 'Work-in-progress capital projects with contractor details, contract amounts and physical progress',
    from: `projects.wip_project p
      LEFT JOIN core.org_unit d ON d.id = p.owner_unit_id
      LEFT JOIN core.code_value sf ON sf.id = p.source_of_funds_id`,
    viewPermission: 'projects.wip.view',
    pk: 'p.id',
    link: '/registers/projects/{id}',
    searchColumns: ['project_name', 'contractor_name', 'contract_ref', 'doc_no', 'location'],
    columns: [
      { key: 'doc_no',                   label: 'Doc no.',              type: 'text',   sql: 'p.doc_no',                       width: 18 },
      { key: 'project_name',             label: 'Project name',         type: 'text',   sql: 'p.name',                         width: 36 },
      { key: 'project_type',             label: 'Type',                 type: 'enum',   sql: 'p.project_type',
        enumValues: ['road','building','borehole','bridge','other'],                                                             width: 12 },
      { key: 'department',               label: 'Department',           type: 'text',   sql: 'd.name',                         width: 26 },
      { key: 'location',                 label: 'Location',             type: 'text',   sql: 'p.location',                     width: 24 },
      { key: 'contractor_name',          label: 'Contractor',           type: 'text',   sql: 'p.contractor_name',              width: 28 },
      { key: 'contract_ref',             label: 'Contract ref.',        type: 'text',   sql: 'p.contract_ref',                 width: 20 },
      { key: 'contract_amount',          label: 'Contract amount (KES)', type: 'money', sql: 'p.contract_amount',              width: 20 },
      { key: 'wip_balance',              label: 'WIP balance (KES)',    type: 'money',  sql: 'p.wip_balance',                  width: 18 },
      { key: 'next_year_commitments',    label: 'Next yr. commitments', type: 'money',  sql: 'p.next_year_commitments',        width: 20 },
      { key: 'physical_progress_pct',    label: 'Physical progress (%)',type: 'number', sql: 'p.physical_progress_pct',        width: 16 },
      { key: 'start_date',               label: 'Start date',           type: 'date',   sql: 'p.start_date',                   width: 12 },
      { key: 'expected_completion_date', label: 'Expected completion',  type: 'date',   sql: 'p.expected_completion_date',     width: 18 },
      { key: 'last_progress_update',     label: 'Last progress update', type: 'date',   sql: 'p.last_progress_update',         width: 18 },
      { key: 'source_of_funds',          label: 'Source of funds',      type: 'text',   sql: 'sf.name',                        width: 24 },
      { key: 'state',                    label: 'State',                type: 'enum',   sql: 'p.state',
        enumValues: ['draft','submitted','in_approval','approved','active','stalled','capitalised','written_off','cancelled'],  width: 14 },
    ],
    defaultColumns: ['doc_no', 'project_name', 'project_type', 'department', 'contract_amount', 'wip_balance', 'physical_progress_pct', 'expected_completion_date', 'state'],
    defaultSort: [{ field: 'state', dir: 'asc' }, { field: 'project_name', dir: 'asc' }],
    dateFields: ['start_date', 'expected_completion_date', 'last_progress_update'],
    scope: deptScope('p.owner_unit_id', 'projects.wip.view'),
  });

  // ── WIP project costs ──────────────────────────────────────────────────────
  registerDataset({
    key: 'wip_costs',
    label: 'WIP project costs',
    module: 'projects',
    description: 'Cost certificates and expenditure lines per WIP project',
    from: `projects.wip_cost c
      JOIN projects.wip_project p ON p.id = c.project_id
      LEFT JOIN core.org_unit d ON d.id = p.owner_unit_id
      LEFT JOIN core.code_value sf ON sf.id = c.source_of_funds_id`,
    viewPermission: 'projects.wip.view',
    pk: 'c.id',
    searchColumns: ['project_name', 'certificate_no', 'doc_no', 'description'],
    columns: [
      { key: 'doc_no',         label: 'Cost doc no.',    type: 'text',  sql: 'c.doc_no',          width: 18 },
      { key: 'cost_date',      label: 'Cost date',       type: 'date',  sql: 'c.cost_date',       width: 12 },
      { key: 'project_name',   label: 'Project',         type: 'text',  sql: 'p.name',            width: 34 },
      { key: 'project_type',   label: 'Project type',    type: 'enum',  sql: 'p.project_type',
        enumValues: ['road','building','borehole','bridge','other'],                                width: 12 },
      { key: 'department',     label: 'Department',      type: 'text',  sql: 'd.name',            width: 26 },
      { key: 'certificate_no', label: 'Certificate no.', type: 'text',  sql: 'c.certificate_no',  width: 18 },
      { key: 'description',    label: 'Description',     type: 'text',  sql: 'c.description',     width: 34 },
      { key: 'amount',         label: 'Amount (KES)',     type: 'money', sql: 'c.amount',          width: 18 },
      { key: 'source_of_funds',label: 'Source of funds', type: 'text',  sql: 'sf.name',           width: 24 },
      { key: 'state',          label: 'State',           type: 'enum',  sql: 'c.state',
        enumValues: ['draft','submitted','in_approval','approved','posted','cancelled'],            width: 12 },
    ],
    defaultColumns: ['cost_date', 'project_name', 'certificate_no', 'description', 'amount', 'state'],
    defaultSort: [{ field: 'cost_date', dir: 'desc' }],
    dateFields: ['cost_date'],
    scope: deptScope('p.owner_unit_id', 'projects.wip.view'),
  });
}
