import type { RoleCode } from "./types";

export const ROLES: Record<RoleCode, { name: string; short: string; scope: "county" | "department" | "store" | "own" }> = {
  HAMU: { name: "Head of Asset Management Unit", short: "Head of AMU", scope: "county" },
  AMUO: { name: "AMU Officer", short: "AMU Officer", scope: "county" },
  DACO: { name: "Departmental Accounting Officer", short: "Dept. Accounting Officer", scope: "department" },
  DASO: { name: "Departmental Asset Officer", short: "Dept. Asset Officer", scope: "department" },
  VAL: { name: "Valuer", short: "Valuer", scope: "county" },
  MSK: { name: "Main County Storekeeper", short: "Main Storekeeper", scope: "store" },
  DSK: { name: "Departmental Storekeeper", short: "Dept. Storekeeper", scope: "store" },
  CUST: { name: "Custodian Officer", short: "Custodian", scope: "own" },
  PROC: { name: "Procurement / Disposal Committee Secretary", short: "Procurement", scope: "county" },
  FACC: { name: "Finance Accountant", short: "Finance Accountant", scope: "county" },
  IA: { name: "Internal Audit", short: "Internal Audit", scope: "county" },
  DF: { name: "Director — Finance", short: "Director Finance", scope: "county" },
  CECM: { name: "CECM — Finance", short: "CECM Finance", scope: "county" },
  GOV: { name: "Governor", short: "Governor", scope: "county" },
  ICT: { name: "ICT System Administrator", short: "ICT Admin", scope: "county" },
};

export const ROLE_OPTIONS = (Object.keys(ROLES) as RoleCode[]).map((r) => ({ value: r, label: `${ROLES[r].short} (${r})` }));
export const defaultScope = (r: RoleCode): string => ROLES[r].scope;
