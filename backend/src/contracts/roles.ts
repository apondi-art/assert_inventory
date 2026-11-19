/**
 * Role codes and display info (Developer Guide §4, Roles & Rights chart).
 * The chart lists CECM Finance and the Governor as separate offices, so the
 * guide's single `EXV` role is split into `CECM` and `GOV` (15 roles).
 */
export const Role = {
  HAMU: 'HAMU',
  AMUO: 'AMUO',
  DACO: 'DACO',
  DASO: 'DASO',
  VAL: 'VAL',
  MSK: 'MSK',
  DSK: 'DSK',
  CUST: 'CUST',
  PROC: 'PROC',
  FACC: 'FACC',
  IA: 'IA',
  DF: 'DF',
  CECM: 'CECM',
  GOV: 'GOV',
  ICT: 'ICT',
} as const;

export type RoleCode = (typeof Role)[keyof typeof Role];
export const ROLE_CODES = Object.values(Role) as RoleCode[];

export type ScopeType = 'county' | 'department' | 'store' | 'own' | 'none';

export interface RoleDefinition {
  code: RoleCode;
  name: string;
  shortName: string;
  defaultScope: ScopeType;
  scope: string;
  description: string;
}

export const RoleInfo: Record<RoleCode, RoleDefinition> = {
  HAMU: {
    code: 'HAMU',
    name: 'Head of Asset Management Unit',
    shortName: 'Head of AMU',
    defaultScope: 'county',
    scope: 'County-wide — all departments and stores',
    description:
      'Super administrator: users, roles, configuration, final validation and posting, period close. Statutory approvals stay separate.',
  },
  AMUO: {
    code: 'AMUO',
    name: 'AMU Officer',
    shortName: 'AMU Officer',
    defaultScope: 'county',
    scope: 'County-wide — all departments and stores',
    description: 'Registrar and validator: second pair of eyes so the Head of AMU is not both maker and checker.',
  },
  DACO: {
    code: 'DACO',
    name: 'Departmental Accounting Officer',
    shortName: 'Dept. Accounting Officer',
    defaultScope: 'department',
    scope: 'Own department(s) only',
    description: 'Departmental approver for registrations, movements, transfers, disposals (endorse) and reports (certify).',
  },
  DASO: {
    code: 'DASO',
    name: 'Departmental Asset Officer',
    shortName: 'Dept. Asset Officer',
    defaultScope: 'department',
    scope: 'Own department(s) only',
    description: 'Initiator and data entry: registers assets, requests movements, verifies assets.',
  },
  VAL: {
    code: 'VAL',
    name: 'Valuer',
    shortName: 'Valuer',
    defaultScope: 'county',
    scope: 'County-wide — by asset class',
    description: 'Proposes depreciation rates, useful lives and residual values; initiates revaluation and impairment.',
  },
  MSK: {
    code: 'MSK',
    name: 'Main County Storekeeper',
    shortName: 'Main Storekeeper',
    defaultScope: 'store',
    scope: 'Main County Store',
    description: 'Supply chain officer for the Main County Store: GRNs, issues, stock adjustments.',
  },
  DSK: {
    code: 'DSK',
    name: 'Departmental Storekeeper',
    shortName: 'Dept. Storekeeper',
    defaultScope: 'store',
    scope: 'Own store(s) only',
    description: 'Runs departmental stores: receipts, issues, stock counts, equipment sign-out.',
  },
  CUST: {
    code: 'CUST',
    name: 'Custodian Officer',
    shortName: 'Custodian',
    defaultScope: 'own',
    scope: 'Own assigned assets only',
    description: 'Any staff member holding assets: acknowledges custody, reports faults and losses.',
  },
  PROC: {
    code: 'PROC',
    name: 'Procurement Officer / Disposal Committee Secretary',
    shortName: 'Procurement',
    defaultScope: 'county',
    scope: 'County-wide',
    description: 'Links purchase orders to registrations; carries the statutory disposal process.',
  },
  FACC: {
    code: 'FACC',
    name: 'Finance Accountant',
    shortName: 'Finance Accountant',
    defaultScope: 'county',
    scope: 'County-wide',
    description: 'Owns cash, bank, imprest, loans, payables, pensions, reconciliation; approves capitalisation.',
  },
  IA: {
    code: 'IA',
    name: 'Internal Audit',
    shortName: 'Internal Audit',
    defaultScope: 'county',
    scope: 'County-wide, read-only',
    description: 'Independent assurance with read-only access, including the full audit trail.',
  },
  DF: {
    code: 'DF',
    name: 'Director — Finance',
    shortName: 'Director Finance',
    defaultScope: 'county',
    scope: 'County-wide, read-only',
    description: 'Oversight: monitors AMU performance and reports. No operational rights.',
  },
  CECM: {
    code: 'CECM',
    name: 'CECM — Finance',
    shortName: 'CECM Finance',
    defaultScope: 'county',
    scope: 'County dashboards, read-only',
    description: 'County-wide viewer of dashboards and reports. No data entry or approvals.',
  },
  GOV: {
    code: 'GOV',
    name: 'Governor',
    shortName: 'Governor',
    defaultScope: 'county',
    scope: 'County dashboards, read-only',
    description: 'Executive viewer of the county asset dashboard and management reports.',
  },
  ICT: {
    code: 'ICT',
    name: 'ICT System Administrator',
    shortName: 'ICT Admin',
    defaultScope: 'county', // technical permissions only; the matrix grants no business data
    scope: 'No business data',
    description: 'Technical only: resets MFA, revokes sessions, system health and backups. Cannot assign business roles or post.',
  },
};
