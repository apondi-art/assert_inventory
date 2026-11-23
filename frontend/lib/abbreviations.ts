import { ROLES } from "./roles";
/**
 * Central abbreviation registry.
 *
 * Static fallback — always available even before the API loads.
 * Live entries from core.abbreviation (DB) are merged in at startup via
 * loadAbbreviations(), called by useAbbreviationsSync() in the app layout.
 *
 * To add a new abbreviation without the UI: insert one line in ABBR below,
 * then also add it to the reference seed so the DB stays in sync.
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
  // Role codes are never shown to users: show the role's name instead.
  const role = (ROLES as Record<string, { name: string }>)[abbr];
  if (role) return role.name;
  const meaning = ABBR[abbr];
  return meaning ? `${abbr} (${meaning})` : abbr;
}

/**
 * Returns the plain-language name only, with no code ("Register new asset").
 * Falls back to the bare abbreviation if it is not registered.
 */
export function plainName(abbr: string): string {
  const role = (ROLES as Record<string, { name: string }>)[abbr];
  if (role) return role.name;
  return ABBR[abbr] ?? abbr;
}

/**
 * Called once at app startup with the rows fetched from /core/abbreviations.
 * Merges DB entries into the live registry — DB takes precedence over static defaults.
 */
export function loadAbbreviations(rows: { code: string; meaning: string }[]) {
  for (const { code, meaning } of rows) {
    ABBR[code] = meaning;
  }
}
