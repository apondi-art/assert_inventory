/**
 * Default document types and approval routes (guide §5 transaction catalogue, §11.2 WIP).
 * Routes are DATA: these are only the seed; the Head of AMU edits them in the UI and every
 * edit creates a new version. Dev B / Dev C: add yours here or call seedRoute() from your module seed.
 */
export interface StepDef {
  name: string;
  roles: string[];
  scope?: 'initiator_department' | 'receiving_department' | 'county' | 'named_user';
  kind?: 'approve' | 'endorse' | 'accept' | 'validate' | 'statutory_approve';
  sla?: number;
  canReturn?: boolean;
  esign?: boolean;
}
export interface DocTypeDef {
  code: string;
  name: string;
  module: string;
  prefix: string;
  steps: StepDef[];
}

const daco: StepDef = { name: 'Departmental approval', roles: ['DACO'], scope: 'initiator_department', kind: 'approve', sla: 48 };
const amu: StepDef = { name: 'AMU validation and posting', roles: ['AMUO', 'HAMU'], scope: 'county', kind: 'validate', sla: 48 };
const hamu = (name = 'Head of AMU approval'): StepDef => ({ name, roles: ['HAMU'], scope: 'county', kind: 'validate', sla: 48 });
const facc = (name: string, kind: StepDef['kind'] = 'approve'): StepDef => ({ name, roles: ['FACC'], scope: 'county', kind, sla: 72 });

export const DOCUMENT_TYPES: DocTypeDef[] = [
  { code: 'REG', name: 'Register new acquisition', module: 'assets', prefix: 'assets.registration', steps: [daco, amu] },
  { code: 'OPN', name: 'Opening balance', module: 'assets', prefix: 'assets.registration', steps: [hamu('HAMU approval of opening balances')] },
  { code: 'TIN', name: 'Transfer in / donation received', module: 'assets', prefix: 'assets.registration', steps: [daco, amu] },
  { code: 'CAP', name: 'Capitalise WIP', module: 'projects', prefix: 'projects.capitalisation', steps: [facc('Finance approval'), hamu('HAMU posting')] },
  { code: 'MOV', name: 'Internal movement', module: 'assets', prefix: 'assets.movement', steps: [daco] },
  {
    code: 'TRF', name: 'Interdepartmental transfer', module: 'assets', prefix: 'assets.transfer',
    steps: [
      { name: 'Sending department release', roles: ['DACO'], scope: 'initiator_department', kind: 'approve', sla: 48 },
      { name: 'Receiving department acceptance', roles: ['DACO'], scope: 'receiving_department', kind: 'accept', sla: 48 },
      { ...amu, name: 'AMU validation' },
    ],
  },
  { code: 'HOV', name: 'Handover (staff exit)', module: 'assets', prefix: 'assets.custody', steps: [daco] },
  { code: 'MNT', name: 'Major maintenance', module: 'assets', prefix: 'assets.registration', steps: [daco, facc('Finance approval')] },
  { code: 'DEP', name: 'Depreciation run', module: 'valuation', prefix: 'valuation.depreciation', steps: [{ name: 'AMU Officer review', roles: ['AMUO'], scope: 'county', kind: 'approve', sla: 24 }, hamu('HAMU posting')] },
  { code: 'RVL', name: 'Revaluation', module: 'valuation', prefix: 'valuation.revaluation', steps: [{ name: 'AMU Officer review', roles: ['AMUO'], scope: 'county', kind: 'approve', sla: 48 }, hamu('HAMU posting')] },
  { code: 'IMP', name: 'Impairment / reversal', module: 'valuation', prefix: 'valuation.revaluation', steps: [hamu()] },
  { code: 'RCL', name: 'Reclassify', module: 'assets', prefix: 'assets.registration', steps: [hamu()] },
  { code: 'OWN', name: 'Change owning department', module: 'assets', prefix: 'assets.transfer', steps: [facc('Finance approval'), hamu()] },
  { code: 'AMD', name: 'Amend approved record', module: 'assets', prefix: 'assets.registration', steps: [daco, amu] },
  { code: 'REV', name: 'Reverse a posted transaction', module: 'assets', prefix: 'assets.registration', steps: [hamu('HAMU approval of reversal')] },
  {
    code: 'DSP', name: 'Disposal', module: 'assets', prefix: 'assets.disposal',
    steps: [
      { name: 'Departmental endorsement', roles: ['DACO'], scope: 'initiator_department', kind: 'endorse', sla: 48 },
      { ...amu, name: 'AMU file validation', kind: 'validate' },
      { name: 'Disposal Committee / statutory approval', roles: ['PROC'], scope: 'county', kind: 'statutory_approve', sla: 120 },
      { ...amu, name: 'AMU records completion and accounting update', kind: 'validate' },
    ],
  },
  { code: 'LOS', name: 'Loss, theft, damage or write-off', module: 'assets', prefix: 'assets.loss', steps: [daco, { ...amu, name: 'AMU validation' }, facc('Losses delegation approval')] },
  { code: 'FND', name: 'Asset found / recovered', module: 'assets', prefix: 'assets.registration', steps: [daco, amu] },
  { code: 'LSE', name: 'Lease in / lease out', module: 'registers', prefix: 'registers.legal', steps: [hamu()] },
  { code: 'TAG', name: 'Tag issue, reprint, replacement', module: 'assets', prefix: 'assets.tag', steps: [{ name: 'AMU Officer approval', roles: ['AMUO'], scope: 'county', kind: 'approve', sla: 24 }] },
  { code: 'WOP', name: 'Open WIP project', module: 'projects', prefix: 'projects.wip', steps: [daco, amu] },
  { code: 'WCO', name: 'WIP cost posting', module: 'projects', prefix: 'projects.wip', steps: [daco, facc('Finance approval')] },
  { code: 'WMI', name: 'Materials issued to project', module: 'projects', prefix: 'projects.wip', steps: [daco] },
  { code: 'WVR', name: 'Contract variation', module: 'projects', prefix: 'projects.wip', steps: [daco, hamu()] },
  { code: 'WPR', name: 'Progress update', module: 'projects', prefix: 'projects.wip', steps: [] },
  { code: 'WST', name: 'Mark WIP stalled', module: 'projects', prefix: 'projects.wip', steps: [daco] },
  { code: 'WRS', name: 'Resume stalled WIP', module: 'projects', prefix: 'projects.wip', steps: [daco] },
  { code: 'WRL', name: 'Retention release', module: 'projects', prefix: 'projects.wip', steps: [daco, facc('Finance approval')] },
  { code: 'WIM', name: 'Impair or write off abandoned WIP', module: 'projects', prefix: 'projects.wip', steps: [hamu()] },
  { code: 'WTR', name: 'Transfer cost between projects', module: 'projects', prefix: 'projects.wip', steps: [hamu()] },
  // Inventory (Procurement and Stores guide §5 was not available: Dev C refines these routes)
  { code: 'OPB', name: 'Opening stock balance', module: 'inventory', prefix: 'inventory.grn', steps: [hamu()] },
  { code: 'GRN', name: 'Goods received note', module: 'inventory', prefix: 'inventory.grn', steps: [{ name: 'Inspection and acceptance', roles: ['DACO'], scope: 'initiator_department', kind: 'approve', sla: 48 }] },
  { code: 'REQ', name: 'Store requisition', module: 'inventory', prefix: 'inventory.requisition', steps: [{ name: 'Requisition review', roles: ['MSK'], scope: 'county', kind: 'approve', sla: 24 }] },
  { code: 'ADJ', name: 'Stock adjustment', module: 'inventory', prefix: 'inventory.adjustment', steps: [{ name: 'Departmental approval', roles: ['DACO'], scope: 'initiator_department', kind: 'approve', sla: 48 }] },
  { code: 'STK', name: 'Stock-take variance', module: 'inventory', prefix: 'inventory.stocktake', steps: [{ name: 'Variance approval', roles: ['DACO'], scope: 'initiator_department', kind: 'approve', sla: 48 }] },
];
