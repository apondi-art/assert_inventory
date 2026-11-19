/**
 * KatIMS — Permission Stubs (Kisumu County IAMS · Section 4)
 * ─────────────────────────────────────────────────────────────────────────────
 ───────────────────────────────────────────────────────────────────────
 */

// ─── 1. Role Codes (Section 4 of the spec) ───────────────────────────────────
//
// Use these constants everywhere. Never type raw strings like 'admin' or 'HAMU'.
//
export const Role = {
  HAMU:  'HAMU',   // Head of Asset Management Unit — county-wide super administrator
  AMUO:  'AMUO',   // AMU Officer — county-wide registrar / validator
  DACO:  'DACO',   // Departmental Accounting Officer — own department(s)
  DASO:  'DASO',   // Departmental Asset Officer — own department(s)
  VAL:   'VAL',    // Valuer — county-wide, by asset class
  MSK:   'MSK',    // Main County Storekeeper / procurement officer — main store
  DSK:   'DSK',    // Departmental Storekeeper — own store(s)
  CUST:  'CUST',   // Custodian officer — own assigned assets only
  PROC:  'PROC',   // Procurement Officer / Disposal Committee secretary
  FACC:  'FACC',   // Finance Accountant — financial registers, reconciliation
  IA:    'IA',     // Internal Audit — county-wide read-only
  DF:    'DF',     // Director Finance — county-wide read-only
  EXV:   'EXV',    // Executive viewer (CECM / Governor) — dashboards only
  ICT:   'ICT',    // ICT System Administrator — technical only, no business data
} as const;

export type RoleCode = typeof Role[keyof typeof Role];

// ─── Role display information (used by the frontend to show human-readable names) ───
//
// The frontend imports RoleInfo and uses it to populate dropdowns, user profile
// pages, permission assignment screens, and audit trail labels.
//
// Example (React):
//   import { RoleInfo } from '../../../backend/src/middleware/permissions';
//   <select>
//     {Object.values(RoleInfo).map(r => (
//       <option key={r.code} value={r.code}>{r.name}</option>
//     ))}
//   </select>
//
// Example (audit trail label):
//   const label = RoleInfo[user.role]?.name ?? user.role;
//   // → "Head of Asset Management Unit" instead of "HAMU"
//
export const RoleInfo: Record<RoleCode, {
  code:        RoleCode;
  name:        string;   // full human-readable name shown in the UI
  shortName:   string;   // shorter label for tables and badges
  scope:       string;   // explains what data this role can see
  description: string;   // one sentence shown on the "assign role" screen
}> = {
  HAMU: {
    code:        'HAMU',
    name:        'Head of Asset Management Unit',
    shortName:   'Head of AMU',
    scope:       'County-wide — all departments and stores',
    description: 'Full control: approves assets, transfers, disposals, rate changes, period close and Treasury reports.',
  },
  AMUO: {
    code:        'AMUO',
    name:        'AMU Officer',
    shortName:   'AMU Officer',
    scope:       'County-wide — all departments and stores',
    description: 'Registrar and validator: creates records, generates tags, runs imports, and manages documents.',
  },
  DACO: {
    code:        'DACO',
    name:        'Departmental Accounting Officer',
    shortName:   'Dept. Accounting Officer',
    scope:       'Own department(s) only',
    description: 'Departmental approver for asset registrations, movements, transfers and adjustments.',
  },
  DASO: {
    code:        'DASO',
    name:        'Departmental Asset Officer',
    shortName:   'Dept. Asset Officer',
    scope:       'Own department(s) only',
    description: 'Initiates and enters data: registers assets, requests movements, verifies assets in the field.',
  },
  VAL: {
    code:        'VAL',
    name:        'Valuer',
    shortName:   'Valuer',
    scope:       'County-wide — by asset class',
    description: 'Sets depreciation rates, useful lives and residual values; initiates revaluations and impairments.',
  },
  MSK: {
    code:        'MSK',
    name:        'Main County Storekeeper',
    shortName:   'Main Storekeeper',
    scope:       'Main County Store',
    description: 'Manages goods receipts, issues, inter-store transfers and stock-takes for the Main County Store.',
  },
  DSK: {
    code:        'DSK',
    name:        'Departmental Storekeeper',
    shortName:   'Dept. Storekeeper',
    scope:       'Own department store(s) only',
    description: 'Raises requisitions, receives issues, issues to staff, and counts stock in their department store.',
  },
  CUST: {
    code:        'CUST',
    name:        'Custodian Officer',
    shortName:   'Custodian',
    scope:       'Own assigned assets only',
    description: 'Acknowledges asset assignments, confirms receipts, and reports faults or losses for assets in their care.',
  },
  PROC: {
    code:        'PROC',
    name:        'Procurement Officer',
    shortName:   'Procurement Officer',
    scope:       'County-wide',
    description: 'Links purchase orders to asset registrations and GRNs; provides statutory disposal committee approval.',
  },
  FACC: {
    code:        'FACC',
    name:        'Finance Accountant',
    shortName:   'Finance Accountant',
    scope:       'County-wide — financial registers',
    description: 'Owns cash, bank, imprest, loans, payables and pensions registers; approves large adjustments and write-offs.',
  },
  IA: {
    code:        'IA',
    name:        'Internal Auditor',
    shortName:   'Internal Audit',
    scope:       'County-wide — read-only',
    description: 'Read-only access to all records, audit trail and variance reports; can observe stock-takes.',
  },
  DF: {
    code:        'DF',
    name:        'Director of Finance',
    shortName:   'Director Finance',
    scope:       'County-wide — read-only',
    description: 'Oversight view of all registers, dashboards and reports; no posting rights.',
  },
  EXV: {
    code:        'EXV',
    name:        'Executive Viewer',
    shortName:   'Executive',
    scope:       'County-wide dashboards only',
    description: 'CECM and Governor: summary dashboards and published quarterly reports only.',
  },
  ICT: {
    code:        'ICT',
    name:        'ICT System Administrator',
    shortName:   'ICT Admin',
    scope:       'Technical only — no business data',
    description: 'Creates user accounts, resets MFA, manages integrations and backups. Cannot assign business roles or post transactions.',
  },
};

// ─── 2. User shape passed to every permission check ──────────────────────────

export interface PermissionUser {
  id:             string;
  roles:          RoleCode[];          // a user can hold several roles
  department_id?: string;              // own department (DACO, DASO, DSK, CUST)
  store_ids?:     string[];            // own stores (MSK, DSK)
}

// Helper — does this user hold at least one of the given roles?
const hasRole = (user: PermissionUser, ...roles: RoleCode[]): boolean =>
  roles.some(r => user.roles.includes(r));

// ─── 3. Organisation and code tables (Section 3) ─────────────────────────────
// Only HAMU can configure; AMUO can create entries.

export const canConfigureOrgStructure  = (user: PermissionUser): boolean => hasRole(user, Role.HAMU);
export const canCreateCodeTableEntries = (user: PermissionUser): boolean => hasRole(user, Role.HAMU, Role.AMUO);

// ─── 4. Users, roles and permission matrix (Section 4) ───────────────────────

export const canManageUsers           = (user: PermissionUser): boolean => hasRole(user, Role.HAMU, Role.ICT);
export const canViewPermissionMatrix  = (user: PermissionUser): boolean => hasRole(user, Role.HAMU, Role.AMUO, Role.IA, Role.DF);
export const canEditPermissionMatrix  = (user: PermissionUser): boolean => hasRole(user, Role.HAMU);

// ─── 5. Asset register (Section 5 — WP1, WP2, WP3, WP4) ─────────────────────

/** View any asset record */
export const canViewAsset = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DACO, Role.DASO, Role.VAL,
          Role.DSK, Role.CUST, Role.PROC, Role.FACC, Role.IA, Role.DF, Role.EXV);

/** Register (create) a new asset — DASO initiates; PROC links from a purchase order */
export const canRegisterAsset = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DASO, Role.PROC);

/** Validate and post an asset registration (second pair of eyes) */
export const canPostAssetRegistration = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO);

/** Approve asset registration at department level */
export const canApproveAssetRegistration = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DACO);

// ─── 6. Asset movements and custody (Section 5) ──────────────────────────────

/** Internal movement (same department) — initiate */
export const canInitiateInternalMovement = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DASO);

/** Internal movement — approve (DACO) or post (AMU) */
export const canApproveInternalMovement = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DACO);

/** Interdepartmental transfer — initiate */
export const canInitiateTransfer = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DASO);

/** Interdepartmental transfer — release (sending DACO) or accept (receiving DACO) */
export const canApproveTransfer = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DACO);

/** Assign / reassign custodian */
export const canAssignCustodian = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DACO, Role.DASO);

/** Custodian acknowledges an assignment */
export const canAcknowledgeAssignment = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DACO, Role.DASO, Role.CUST);

/** Equipment sign-out — initiate */
export const canInitiateSignOut = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DACO, Role.DASO);

// ─── 7. Physical verification and tagging (Section 10) ───────────────────────

/** Record verification or condition update */
export const canVerifyAsset = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DASO, Role.DSK);

/** Report a fault (read-only custodians) */
export const canReportFault = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DACO, Role.DASO, Role.DSK, Role.CUST);

/** Generate and print QR / tag labels */
export const canGenerateTags = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO);

/** Request a tag reprint (DASO can request; AMU approves) */
export const canRequestTagReprint = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DASO);

// ─── 8. Valuation — depreciation rates, revaluation, impairment (Section 9) ──

/** Set depreciation rates and useful lives (Valuer proposes; HAMU approves) */
export const canSetDepreciationRates = (user: PermissionUser): boolean =>
  hasRole(user, Role.VAL);

/** Approve depreciation rate changes */
export const canApproveDepreciationRates = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU);

/** Initiate revaluation or impairment */
export const canInitiateRevaluation = (user: PermissionUser): boolean =>
  hasRole(user, Role.VAL, Role.AMUO);

/** Post revaluation or impairment */
export const canPostRevaluation = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU);

/** Run the monthly depreciation batch */
export const canRunDepreciationBatch = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO);

// ─── 9. Disposal and losses (Section 5 — DSP, LOS) ──────────────────────────

/** Initiate a disposal request */
export const canInitiateDisposal = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DASO);

/** Endorse disposal at department level */
export const canEndorseDisposal = (user: PermissionUser): boolean =>
  hasRole(user, Role.DACO);

/** Statutory disposal approval (Disposal Committee / Procurement Officer) */
export const canStatutoryApproveDisposal = (user: PermissionUser): boolean =>
  hasRole(user, Role.PROC);

/** Post disposal completion (AMU) */
export const canPostDisposal = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO);

/** Report a loss or theft */
export const canReportLoss = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DACO, Role.DASO, Role.MSK, Role.DSK, Role.CUST);

/** Approve a loss / write-off (needs losses delegation) */
export const canApproveLoss = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.FACC);

// ─── 10. WIP and major maintenance (Sections 11.1, 11.2) ─────────────────────

/** Initiate a WIP project or cost posting */
export const canInitiateWIP = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DASO, Role.PROC);

/** Approve WIP capitalisation */
export const canApproveCapitalisation = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.FACC);

/** Post WIP capitalisation */
export const canPostCapitalisation = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU);

// ─── 11. Financial registers (Section 11) ────────────────────────────────────
// Cash, bank, investments, receivables, imprest, loans, payables, pensions, etc.

/** Create / record entries in financial registers */
export const canCreateFinancialEntry = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.FACC);

/** Approve financial register entries */
export const canApproveFinancialEntry = (user: PermissionUser): boolean =>
  hasRole(user, Role.FACC);

/** Manage leases, guarantees, and litigation records */
export const canManageLegalRegisters = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.FACC);

// ─── 12. Period close (Section 3) ────────────────────────────────────────────

/** Close an accounting period */
export const canClosePeriod = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.FACC);

// ─── 13. Inventory / stores (Section 4 — stores rights) ─────────────────────
// (Full stores module is in the Procurement and Stores guide — Section 2)

/** Receive goods (GRN) into the Main Store */
export const canPostGRN = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.MSK);

/** Receive a direct delivery into a department store */
export const canPostDepartmentGRN = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.MSK, Role.DSK);

/** Raise a store requisition */
export const canRaiseRequisition = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.MSK, Role.DSK);

/** Review a requisition and set quantity to issue */
export const canReviewRequisition = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.MSK);

/** Issue stock from a store */
export const canIssueStock = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.MSK, Role.DSK);

/** Confirm receipt of a stock issue */
export const canConfirmStockReceipt = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DACO, Role.DASO, Role.MSK, Role.DSK, Role.CUST);

/** Post a stock adjustment */
export const canPostStockAdjustment = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.MSK, Role.DSK);

/** Approve a stock adjustment (two eyes required) */
export const canApproveStockAdjustment = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DACO);

/** Conduct or manage a stock-take */
export const canManageStockTake = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.MSK, Role.DSK);

/** Approve stock-take variance */
export const canApproveStockTakeVariance = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DACO);

/** Write off expired or damaged stock */
export const canWriteOffStock = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.FACC);

// ─── 14. Bulk import (Section 13) ────────────────────────────────────────────

/** Upload a bulk import file */
export const canImport = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.MSK, Role.DSK, Role.FACC);

/** Commit (post) a validated import batch */
export const canCommitImport = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO);

// ─── 15. Reports and exports (Section 12) ────────────────────────────────────

/** Export any report or list */
export const canExport = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DACO, Role.DASO, Role.VAL,
          Role.MSK, Role.DSK, Role.CUST, Role.PROC, Role.FACC, Role.IA, Role.DF);

/** Certify and publish the quarterly Treasury pack */
export const canPublishTreasuryPack = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO);

/** View dashboards (all roles except ICT) */
export const canViewDashboards = (user: PermissionUser): boolean =>
  !hasRole(user, Role.ICT);

// ─── 16. Audit trail (Section 15) ────────────────────────────────────────────

/** Search and export the audit trail */
export const canViewAuditTrail = (user: PermissionUser): boolean =>
  hasRole(user, Role.HAMU, Role.AMUO, Role.DACO, Role.DASO, Role.MSK,
          Role.DSK, Role.CUST, Role.PROC, Role.FACC, Role.IA, Role.DF);

/** View technical logs (ICT only) */
export const canViewTechnicalLogs = (user: PermissionUser): boolean =>
  hasRole(user, Role.ICT);

// ─── 17. Segregation-of-duty helpers ─────────────────────────────────────────
//
// These return false when the user is BOTH the initiator AND the approver
// of the same document. Call them inside the workflow engine.
//
// Usage:
//   if (isSamePersonAsInitiator(approvingUser.id, document.created_by)) {
//     throw { status: 403, message: 'You cannot approve your own transaction', code: 'SOD_VIOLATION' };
//   }

export const isSamePersonAsInitiator = (
  approvingUserId: string,
  initiatorUserId: string
): boolean => approvingUserId === initiatorUserId;

export const hasAlreadyActedOnDocument = (
  userId: string,
  priorActorIds: string[]
): boolean => priorActorIds.includes(userId);
