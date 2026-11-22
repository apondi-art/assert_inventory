/**
 * Central abbreviation registry.
 *
 * To add a new abbreviation: insert one line here.
 * Every page that calls expand() will automatically show the full meaning.
 *
 * Format produced by expand(): "ABBR (Full meaning)"
 */
export const ABBR: Record<string, string> = {
  // ── Inventory ──────────────────────────────────────────────────────────────
  GRN: "Goods Received Note",
  LPO: "Local Purchase Order",
  REQ: "Requisition",
  STK: "Stock-take",
  STO: "Store Transfer Order",

  // ── Asset document types ───────────────────────────────────────────────────
  REG: "Register new asset",
  OPN: "Opening balance",
  TIN: "Transfer in / donation",
  AMD: "Amendment",
  RCL: "Reclassification",
  MNT: "Major maintenance",
  FND: "Found / recovered asset",
  TRF: "Transfer",
  DSP: "Disposal",
  LOS: "Loss Report",
  CAP: "Capitalisation",
  SGO: "Sign-Out",
  SGI: "Sign-In",
  OWN: "Ownership Change",
  RMN: "Routine Maintenance",
  LSE: "Lease",

  // ── Valuation ──────────────────────────────────────────────────────────────
  DEP: "Depreciation",
  RVL: "Revaluation",
  IMP: "Impairment",
  NBV: "Net Book Value",
  WIP: "Work in Progress",

  // ── Roles ──────────────────────────────────────────────────────────────────
  AMU:  "Asset Management Unit",
  MSK:  "Main County Storekeeper",
  DACO: "Departmental Accounting Officer",
  DASO: "Departmental Asset Officer",
  HAMU: "Head of Asset Management Unit",
  AMUO: "AMU Officer",
  PROC: "Procurement / Disposal Committee Secretary",
  FACC: "Finance Accountant",
  IA:   "Internal Audit",
  DF:   "Director of Finance",
  CECM: "CECM — Finance",
  ICT:  "ICT System Administrator",

  // ── Finance ────────────────────────────────────────────────────────────────
  KES: "Kenyan Shilling",
};

/**
 * Returns "ABBR (Full meaning)".
 * Falls back to the bare abbreviation if it is not registered.
 *
 * @example
 * expand("GRN")        // → "GRN (Goods Received Note)"
 * expand("UNKNOWN")    // → "UNKNOWN"
 */
export function expand(abbr: string): string {
  const meaning = ABBR[abbr];
  return meaning ? `${abbr} (${meaning})` : abbr;
}
