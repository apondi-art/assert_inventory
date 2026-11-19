import type { Ctx } from '../../platform/context.js';
import type { Trx } from '../../platform/db.js';
import { toDateOnly } from '../../utils/conventions.js';

export type ImportColumnType = 'text' | 'number' | 'money' | 'date' | 'enum' | 'boolean';

export interface ImportColumn {
  key: string;
  label: string;
  /** Other header spellings seen in the County sheets. */
  aliases?: string[];
  type: ImportColumnType;
  required?: boolean;
  enumValues?: string[];
  /** Duplicates of this column inside one file are errors (serial, chassis, LR no.). */
  unique?: boolean;
  /** Calculated by the system (NBV, annual depreciation, days outstanding): ignored on import, warn if different. */
  computed?: boolean;
}

export interface RowIssue {
  col?: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface ImportEnv {
  ctx: Ctx;
  batch: { id: string; batchNo: string };
  sheetId: string;
  rowNo: number;
  /** Values seen so far in this batch, for cross-sheet reference checks (e.g. a building's LR no. from the land sheet). */
  batchValues: Map<string, Set<string>>;
}

/**
 * Dev B / Dev C register one importer per register (Motor Vehicle, Land, Imprest ...). The
 * framework does reading, mapping, dry-run, error reports, batches, rollback and provenance;
 * the importer only says what a row means.
 */
export interface Importer {
  /** Stable code, e.g. 'MV', 'LAND', 'SUPPLIER'. */
  register: string;
  label: string;
  module: string;
  /** Sheet names this register appears under in the County workbook (trailing spaces and typos included). */
  sheetNames?: string[];
  columns: ImportColumn[];
  /** Registers that must load first (buildings after land, stock after stores). */
  dependsOn?: string[];
  /** Permission needed on top of imports.batch.create. */
  permission?: string;
  /** Department of a row, so department users can only import their own rows. */
  departmentOf?(row: Record<string, unknown>): string | null | Promise<string | null>;
  /** Business validation: duplicates in the database, code-table values exist and are active, date logic. */
  validateRow?(trx: Trx, row: Record<string, unknown>, env: ImportEnv): Promise<RowIssue[]>;
  /** Create the record as a Draft transaction (or opening balance). Returns its id. Imports never bypass approval. */
  toDraft(trx: Trx, row: Record<string, unknown>, env: ImportEnv): Promise<string>;
  /** Round trip: update an existing record from an edited export. Return false if nothing changed. */
  amend?(trx: Trx, row: Record<string, unknown>, existingId: string, rowVersion: number, env: ImportEnv): Promise<boolean>;
  /** Cancel a committed batch that has not been approved yet. */
  cancel?(trx: Trx, recordIds: string[], ctx: Ctx): Promise<void>;
  /** Values for the template's "Read me" sheet. */
  readme?: () => string[][];
}

const importers = new Map<string, Importer>();
export const registerImporter = (i: Importer): void => void importers.set(i.register, i);
export const getImporter = (code: string): Importer | undefined => importers.get(code);
export const listImporters = (): Importer[] => [...importers.values()];

// ── normalisation, matching, coercion ──
export const norm = (s: string): string =>
  s.toLowerCase().replace(/infastructure/g, 'infrastructure').replace(/liabities/g, 'liabilities').replace(/contigent/g, 'contingent').replace(/indeminities/g, 'indemnities')
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();

const tokens = (s: string) => new Set(norm(s).split(' ').filter(Boolean));
export function jaccard(a: string, b: string): number {
  const x = tokens(a);
  const y = tokens(b);
  if (!x.size || !y.size) return 0;
  let inter = 0;
  for (const t of x) if (y.has(t)) inter++;
  return inter / (x.size + y.size - inter);
}

export function suggestRegister(sheetName: string, headers: string[]): { code: string; score: number } | null {
  let best: { code: string; score: number } | null = null;
  for (const imp of importers.values()) {
    let score = 0;
    const names = [imp.label, ...(imp.sheetNames ?? [])];
    if (names.some((n) => norm(n) === norm(sheetName))) score = 1;
    else score = Math.max(...names.map((n) => jaccard(n, sheetName)), 0) * 0.8;
    // header overlap
    const cols = imp.columns.filter((c) => !c.computed);
    const hit = cols.filter((c) => headers.some((h) => matchesHeader(c, h))).length;
    const overlap = cols.length ? hit / cols.length : 0;
    score = Math.max(score, overlap * 0.9);
    if (!best || score > best.score) best = { code: imp.register, score };
  }
  return best && best.score >= 0.4 ? best : null;
}

export function matchesHeader(c: ImportColumn, header: string): boolean {
  const h = norm(header);
  return [c.label, c.key.replace(/_/g, ' '), ...(c.aliases ?? [])].some((n) => norm(n) === h);
}

/** header → column key (or null). Exact/alias match first, then fuzzy token overlap, each column used once. */
export function autoMap(importer: Importer, headers: string[]): Record<string, string | null> {
  const used = new Set<string>();
  const out: Record<string, string | null> = {};
  for (const h of headers) {
    const c = importer.columns.find((x) => !used.has(x.key) && matchesHeader(x, h));
    if (c) { out[h] = c.key; used.add(c.key); }
  }
  for (const h of headers) {
    if (h in out) continue;
    let best: { key: string; s: number } | null = null;
    for (const c of importer.columns) {
      if (used.has(c.key)) continue;
      const s = Math.max(jaccard(c.label, h), ...(c.aliases ?? []).map((a) => jaccard(a, h)));
      if (s >= 0.6 && (!best || s > best.s)) best = { key: c.key, s };
    }
    if (best) { out[h] = best.key; used.add(best.key); } else out[h] = null;
  }
  return out;
}

const excelSerial = (n: number): Date => new Date(Math.round((n - 25569) * 86400_000));
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export function parseDateCell(v: unknown): string | null {
  if (v instanceof Date) return toDateOnly(v);
  if (typeof v === 'number') return v > 20000 && v < 80000 ? toDateOnly(excelSerial(v)) : null;
  const s = String(v).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return fmt(+m[1]!, +m[2]!, +m[3]!);
  m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/.exec(s);
  if (m) return fmt(+m[3]! < 100 ? 2000 + +m[3]! : +m[3]!, +m[2]!, +m[1]!); // Kenya: day first
  m = /^(\d{1,2})[ \-]([A-Za-z]{3})[a-z]*[ \-,]+(\d{4})$/.exec(s);
  if (m && MONTHS.includes(m[2]!.toLowerCase())) return fmt(+m[3]!, MONTHS.indexOf(m[2]!.toLowerCase()) + 1, +m[1]!);
  if (/^\d{4}$/.test(s)) return `${s}-01-01`; // a bare year (year of purchase) is kept as 1 January
  return null;
}
function fmt(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? toDateOnly(dt) : null;
}

export function coerce(v: unknown, c: ImportColumn): { value: unknown; issue?: string } {
  if (v === null || v === undefined || v === '') return { value: null };
  switch (c.type) {
    case 'text': return { value: String(v instanceof Date ? toDateOnly(v) : v).trim() };
    case 'number':
    case 'money': {
      if (typeof v === 'number') return { value: String(v) };
      const s = String(v).replace(/kes|ksh|ksh\.|shs?\.?/gi, '').replace(/[,\s]/g, '');
      if (!/^-?\d+(\.\d+)?$/.test(s)) return { value: null, issue: `"${String(v)}" is not a number` };
      return { value: s };
    }
    case 'date': {
      const d = parseDateCell(v);
      return d ? { value: d } : { value: null, issue: `"${String(v)}" is not a valid date (use dd/mm/yyyy or yyyy-mm-dd)` };
    }
    case 'boolean': {
      const s = String(v).trim().toLowerCase();
      if (['y', 'yes', 'true', '1'].includes(s)) return { value: true };
      if (['n', 'no', 'false', '0'].includes(s)) return { value: false };
      return { value: null, issue: `"${String(v)}" should be Yes or No` };
    }
    case 'enum': {
      const hit = c.enumValues?.find((e) => norm(e) === norm(String(v)));
      return hit ? { value: hit } : { value: null, issue: `"${String(v)}" is not one of: ${(c.enumValues ?? []).join(', ')}` };
    }
  }
}
