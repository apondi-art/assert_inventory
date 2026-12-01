/**
 * Default plain-language wording for every permission, so people can tell WHAT a switch does without
 * decoding `assets.transfer.approve`. These are only defaults: the Head of AMU edits them in the UI
 * (stored in iam.permissions) and the codes never change.
 */
interface ObjectDef { group: string; noun: string; order: number }

/** `module.object` → the task area it belongs to and what it is called in a sentence. */
const OBJECTS: Record<string, ObjectDef> = {
  'assets.asset': { group: 'Asset register', noun: 'the asset register', order: 10 },
  'assets.registration': { group: 'Registering assets', noun: 'new asset registrations', order: 11 },
  'assets.movement': { group: 'Moving assets (same department)', noun: 'asset movements', order: 12 },
  'assets.transfer': { group: 'Transferring assets between departments', noun: 'asset transfers', order: 13 },
  'assets.custody': { group: 'Custody and responsible officers', noun: 'asset custody', order: 14 },
  'assets.signout': { group: 'Equipment sign-out', noun: 'equipment sign-outs', order: 15 },
  'assets.verification': { group: 'Physical verification', noun: 'asset verification', order: 16 },
  'assets.tag': { group: 'Tags and QR labels', noun: 'asset tags', order: 17 },
  'assets.disposal': { group: 'Disposal of assets', noun: 'asset disposals', order: 18 },
  'assets.loss': { group: 'Losses and write-offs', noun: 'asset losses', order: 19 },
  'valuation.rate': { group: 'Depreciation and valuation', noun: 'depreciation rates', order: 20 },
  'valuation.revaluation': { group: 'Depreciation and valuation', noun: 'revaluations and impairments', order: 20 },
  'valuation.depreciation': { group: 'Depreciation and valuation', noun: 'the monthly depreciation run', order: 20 },
  'projects.wip': { group: 'Projects (work in progress)', noun: 'projects under construction', order: 30 },
  'projects.capitalisation': { group: 'Projects (work in progress)', noun: 'capitalising a project into assets', order: 30 },
  'registers.financial': { group: 'Financial registers', noun: 'cash, bank, imprest, loans and payables', order: 40 },
  'registers.legal': { group: 'Legal registers', noun: 'leases, guarantees and litigation', order: 41 },
  'inventory.item': { group: 'Stores and stock', noun: 'stock items and variants', order: 49 },
  'inventory.store': { group: 'Stores and stock', noun: 'stores', order: 49 },
  'inventory.grn': { group: 'Stores and stock', noun: 'goods received into the Main Store', order: 50 },
  'inventory.dept_grn': { group: 'Stores and stock', noun: 'goods received into a department store', order: 50 },
  'inventory.requisition': { group: 'Stores and stock', noun: 'store requisitions', order: 50 },
  'inventory.issue': { group: 'Stores and stock', noun: 'stock issues', order: 50 },
  'inventory.transfer': { group: 'Stores and stock', noun: 'stock transfers between stores', order: 50 },
  'inventory.adjustment': { group: 'Stores and stock', noun: 'stock adjustments', order: 50 },
  'inventory.stocktake': { group: 'Stores and stock', noun: 'stock-takes', order: 50 },
  'inventory.writeoff': { group: 'Stores and stock', noun: 'stock write-offs', order: 50 },
  'reporting.dashboard': { group: 'Reports and exports', noun: 'dashboards', order: 60 },
  'reporting.dataset': { group: 'Reports and exports', noun: 'lists and registers', order: 60 },
  'reporting.view': { group: 'Reports and exports', noun: 'saved views', order: 60 },
  'reporting.download_rule': { group: 'Reports and exports', noun: 'rules that release downloads without approval', order: 60 },
  'reporting.report': { group: 'Reports and exports', noun: 'reports', order: 60 },
  'reporting.treasury': { group: 'Treasury pack', noun: 'the quarterly Treasury pack', order: 61 },
  'reporting.certify': { group: 'Treasury pack', noun: 'departmental report certification', order: 61 },
  'imports.batch': { group: 'Bulk import', noun: 'bulk imports', order: 62 },
  'workflow.queue': { group: 'Approvals', noun: 'the approvals inbox', order: 70 },
  'workflow.route': { group: 'Approvals', noun: 'approval routes', order: 70 },
  'workflow.exception': { group: 'Approvals', noun: 'requests with no approver', order: 70 },
  'iam.user': { group: 'Users and access', noun: 'user accounts', order: 80 },
  'iam.role': { group: 'Users and access', noun: 'role assignments', order: 80 },
  'iam.matrix': { group: 'Users and access', noun: 'the permission matrix', order: 80 },
  'iam.delegation': { group: 'Users and access', noun: 'delegation of approval rights', order: 80 },
  'iam.session': { group: 'Users and access', noun: 'user sessions', order: 80 },
  'iam.access_review': { group: 'Users and access', noun: 'quarterly access reviews', order: 80 },
  'core.org': { group: 'Organisation and master data', noun: 'the organisation structure', order: 90 },
  'core.code_table': { group: 'Organisation and master data', noun: 'code tables (classes, funds, conditions…)', order: 90 },
  'core.period': { group: 'Organisation and master data', noun: 'financial periods', order: 90 },
  'core.series': { group: 'Organisation and master data', noun: 'number series', order: 90 },
  'audit.event': { group: 'Audit and system', noun: 'the audit trail', order: 100 },
  'audit.technical': { group: 'Audit and system', noun: 'technical logs', order: 100 },
  'notifications.template': { group: 'Audit and system', noun: 'notification wording', order: 100 },
  'system.health': { group: 'Audit and system', noun: 'system health', order: 100 },
  'system.config': { group: 'Audit and system', noun: 'system configuration', order: 100 },
  'system.backup': { group: 'Audit and system', noun: 'backups and recovery', order: 100 },
};

const ACTIONS: Record<string, { verb: string; sentence: (n: string) => string }> = {
  view: { verb: 'See', sentence: (n) => `Can open and read ${n}, within their scope.` },
  create: { verb: 'Start', sentence: (n) => `Can start and save drafts of ${n}, then submit them for approval.` },
  edit_draft: { verb: 'Edit drafts of', sentence: (n) => `Can change ${n} that are still drafts.` },
  request: { verb: 'Request', sentence: (n) => `Can ask for ${n}; someone else must approve.` },
  approve: { verb: 'Approve', sentence: (n) => `Can approve ${n} when they are assigned the step. Never their own submissions.` },
  endorse: { verb: 'Endorse', sentence: (n) => `Can endorse ${n} at department level before it goes on.` },
  validate_post: { verb: 'Validate and post', sentence: (n) => `Final check of ${n}, then posts it to the county register.` },
  configure: { verb: 'Set up', sentence: (n) => `Can change the settings of ${n}.` },
  export: { verb: 'Export', sentence: (n) => `Can download ${n} to Excel, CSV or PDF.` },
  export_pii: { verb: 'See unmasked personal data in', sentence: (n) => `Sees ID numbers, phone numbers and similar details in ${n} without masking. Every view is logged.` },
  publish: { verb: 'Publish', sentence: (n) => `Can share ${n} with the whole county.` },
  assign: { verb: 'Assign', sentence: (n) => `Can give or take away ${n}.` },
  reset_mfa: { verb: 'Reset two-step verification for', sentence: (n) => `Can reset the authenticator app of ${n}; does not give access to business data.` },
  revoke: { verb: 'End', sentence: (n) => `Can sign people out of ${n}.` },
  confirm: { verb: 'Confirm', sentence: (n) => `Can confirm or revoke access in ${n}.` },
  resolve: { verb: 'Resolve', sentence: (n) => `Can assign an approver for ${n}.` },
  close: { verb: 'Close', sentence: (n) => `Can close ${n} (needs a different person from whoever soft-closed it).` },
  review: { verb: 'Review', sentence: (n) => `Reviews ${n} before the Head of AMU posts it.` },
  acknowledge: { verb: 'Acknowledge', sentence: (n) => `Confirms they hold the assets assigned to them (${n}).` },
  report_fault: { verb: 'Report faults on', sentence: (n) => `Can report a fault or damage on ${n}.` },
  request_reprint: { verb: 'Request a reprint of', sentence: (n) => `Can ask for a replacement of ${n}; the AMU approves.` },
  statutory_approve: { verb: 'Give statutory approval for', sentence: (n) => `Legal approval of ${n} (Disposal Committee). Assigned to named officers, never to the Head of AMU.` },
  accounting_officer_approve: { verb: 'Give Accounting Officer approval for', sentence: (n) => `Accounting Officer's approval of ${n}. Assigned to a named officer with a legal basis.` },
  delegated_approve: { verb: 'Approve under the losses delegation for', sentence: (n) => `Approves ${n} under a formal delegation. Assigned to a named officer.` },
};

/** Specific wording where the template reads badly. */
const OVERRIDES: Record<string, { label: string; description: string }> = {
  'workflow.queue.view': { label: 'Use the approvals inbox', description: 'Sees requests waiting for them to approve and the ones they submitted.' },
  'reporting.dashboard.view': { label: 'See dashboards', description: 'Sees the dashboard for their role (executives see county summaries only).' },
  'assets.asset.view': { label: 'See assets', description: 'Can open and read assets in the register, within their department or store scope.' },
  'assets.custody.create': { label: 'Assign assets to custodians', description: 'Can assign or reassign the officer responsible for an asset.' },
  'iam.user.create': { label: 'Create user accounts', description: 'Can create accounts and send invitations. Accounts are never deleted, only deactivated.' },
  'iam.user.configure': { label: 'Edit and deactivate users', description: 'Can change a user’s details, unlock them, deactivate them or reactivate them.' },
  'iam.user.request': { label: 'Ask for an account for a colleague', description: 'Can request a new account for someone in their own department. The Head of AMU approves.' },
  'iam.matrix.configure': { label: 'Propose permission changes', description: 'Can propose changes to this screen. A second officer must approve before anything changes.' },
  'iam.matrix.approve': { label: 'Review permission changes', description: 'Can approve or reject permission changes proposed by someone else.' },
  'iam.role.assign': { label: 'Give people roles', description: 'Can assign roles and scopes to users, and name officers for statutory approvals.' },
  'core.period.close': { label: 'Close a financial period', description: 'Can close a period that someone else soft-closed. Nothing can be posted into it afterwards.' },
  'core.period.configure': { label: 'Open, soft-close and reopen periods', description: 'Can create financial years and soft-close or reopen periods.' },
  'audit.event.view': { label: 'See the audit trail (own scope)', description: 'Sees audit events for their own department or their own actions.' },
  'audit.event.view_all': { label: 'See the whole county audit trail', description: 'Sees every audit event across the county. Read-only; nobody can edit the audit trail.' },
  'reporting.dataset.export': { label: 'Export lists and registers', description: 'Can download any list they may see to Excel, CSV or PDF. Every export is logged.' },
  'imports.batch.validate_post': { label: 'Save bulk imports', description: 'Can commit a validated bulk import, including sheet by sheet.' },
  'system.config.configure': { label: 'Change system settings', description: 'Technical settings only (integrations, backups). No business data.' },
};

export interface PermissionLabel { label: string; description: string; group: string; order: number }

export function defaultLabel(key: string): PermissionLabel {
  const [module = '', object = '', ...rest] = key.split('.');
  const action = rest.join('.');
  const obj = OBJECTS[`${module}.${object}`] ?? { group: 'Other', noun: `${module} ${object}`.replace(/_/g, ' '), order: 999 };
  const act = ACTIONS[action] ?? { verb: action.replace(/_/g, ' '), sentence: (n: string) => `Can ${action.replace(/_/g, ' ')} ${n}.` };
  const o = OVERRIDES[key];
  return {
    label: o?.label ?? `${act.verb} ${obj.noun}`.replace(/^./, (c) => c.toUpperCase()),
    description: o?.description ?? act.sentence(obj.noun),
    group: obj.group,
    order: obj.order,
  };
}
