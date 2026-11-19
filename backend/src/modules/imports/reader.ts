import { Readable } from 'node:stream';
import ExcelJS from 'exceljs';
import { parse as parseCsv } from 'csv-parse/sync';
import { unzipSync } from 'fflate';

/**
 * Reads the County's real workbooks, which are messy (guide §13.3): title rows above the header,
 * "Column1…" placeholder headers with the real headers on the next row, two-row merged headers
 * (Opening / Additions / Closing; Register / Accounting / Difference), a "Prepared by / Checked by /
 * Authorized by" block under the data, and a 16-row × 16,355-column sheet with 21 real columns.
 */
export interface RawSheet {
  name: string;
  headerRow: number; // 1-based row number of the (last) header row
  headers: string[];
  placeholderCols: number[]; // indexes whose header was blank / "0" / "Column1" but have data
  rows: { rowNo: number; values: unknown[] }[];
  rowsRead: number;
}

const MAX_SCAN = 40;

function cellValue(v: unknown): unknown {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if ('result' in o) return cellValue(o.result);
    if ('richText' in o && Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((t) => t.text).join('');
    if ('text' in o) return cellValue(o.text);
    if ('error' in o) return null;
    return JSON.stringify(v);
  }
  if (typeof v === 'string') {
    const t = v.replace(/\u00a0/g, ' ').trim();
    return t === '' ? null : t;
  }
  return v;
}

const isBlank = (v: unknown) => v === null || v === undefined || v === '';
const isNumeric = (v: unknown) => typeof v === 'number' || v instanceof Date || (typeof v === 'string' && /^[\d,.\-/ :]+$/.test(v) && /\d/.test(v));
const textOf = (v: unknown) => (isBlank(v) ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).replace(/\s+/g, ' ').trim());
const PLACEHOLDER = /^(column\d*|unnamed.*|0|_?\d)$/i;
const FOOTER = /^\s*(prepared|checked|authori[sz]ed|verified|approved)\s+by\b/i;

const nonEmpty = (r: unknown[]) => r.filter((v) => !isBlank(v)).length;
const textShare = (r: unknown[]) => {
  const ne = r.filter((v) => !isBlank(v));
  return ne.length ? ne.filter((v) => !isNumeric(v)).length / ne.length : 0;
};
const trimRow = (r: unknown[]) => { let n = r.length; while (n > 0 && isBlank(r[n - 1])) n--; return r.slice(0, n); };

export function detectHeaders(scan: unknown[][]): { headerIdx: number; headers: string[]; lastHeaderIdx: number } | null {
  let h = scan.findIndex((r) => nonEmpty(r) >= 3 && textShare(r) >= 0.7);
  // narrow registers (two columns): accept a text row followed by another populated row
  if (h < 0) h = scan.findIndex((r, i) => nonEmpty(r) >= 2 && textShare(r) >= 0.9 && !!scan[i + 1] && nonEmpty(scan[i + 1]!) >= 2);
  if (h < 0) return null;
  const width = Math.max(...scan.slice(h, h + 4).map((r) => r.length), 0);
  let cur = Array.from({ length: width }, (_, i) => textOf(scan[h]![i]));
  let last = h;
  const isPh = (x: string) => x === '' || PLACEHOLDER.test(x);
  const looksLikeHeader = (r?: unknown[]) => !!r && nonEmpty(r) >= 2 && textShare(r) >= 0.8 && !isNumeric(r.find((v) => !isBlank(v)));
  const placeholderShare = (r: string[]) => {
    const ne = r.filter((x) => x !== '');
    return ne.length ? ne.filter((x) => PLACEHOLDER.test(x)).length / ne.length : 0;
  };

  // 1) "Column1…Column28" placeholder row: the real headers are on the next row
  if (placeholderShare(cur) >= 0.3 && looksLikeHeader(scan[last + 1])) {
    const next = scan[last + 1]!;
    cur = cur.map((t, i) => textOf(next[i]) || (PLACEHOLDER.test(t) ? '' : t));
    last++;
  }
  // 2) two-row headers (merged cells): forward-fill the parent over blanks / placeholders, then "Parent / Sub"
  for (let k = 0; k < 2; k++) {
    const next = scan[last + 1];
    if (!looksLikeHeader(next)) break;
    const used = cur.slice(0, cur.findLastIndex((x) => !isPh(x)) + 1);
    if (!used.some(isPh)) break; // no merged gaps in the header row: the next row is data
    let parent = '';
    cur = cur.map((t, i) => {
      if (!isPh(t)) parent = t;
      const sub = textOf(next![i]);
      const p = !isPh(t) ? t : sub !== '' ? parent : '';
      return sub !== '' && p !== '' && sub !== p ? `${p} / ${sub}` : sub !== '' ? sub : p;
    });
    last++;
  }
  return { headerIdx: h, headers: cur, lastHeaderIdx: last };
}

export function shapeSheet(name: string, all: unknown[][], rowNumbers: number[]): RawSheet {
  const scan = all.slice(0, MAX_SCAN);
  const found = detectHeaders(scan);
  if (!found) return { name, headerRow: 0, headers: [], placeholderCols: [], rows: [], rowsRead: 0 };
  const dataStart = found.lastHeaderIdx + 1;
  const rows: RawSheet['rows'] = [];
  let usedWidth = found.headers.findLastIndex((x) => x !== '') + 1;
  for (let i = dataStart; i < all.length; i++) {
    const r = all[i]!;
    if (r.some((v) => typeof v === 'string' && FOOTER.test(v))) break; // stop at the signature block
    const t = trimRow(r);
    if (!t.length) continue;
    rows.push({ rowNo: rowNumbers[i]!, values: t });
    usedWidth = Math.max(usedWidth, t.length);
  }
  const headers = Array.from({ length: usedWidth }, (_, i) => found.headers[i] ?? '');
  const placeholderCols: number[] = [];
  headers.forEach((h, i) => {
    const hasData = rows.some((r) => !isBlank(r.values[i]));
    if ((h === '' || PLACEHOLDER.test(h)) && hasData) placeholderCols.push(i);
  });
  // drop columns that are empty everywhere (header blank and no data)
  const keep = headers.map((h, i) => (h !== '' && !PLACEHOLDER.test(h)) || rows.some((r) => !isBlank(r.values[i])));
  const idx = keep.map((k, i) => (k ? i : -1)).filter((i) => i >= 0);
  return {
    name, headerRow: rowNumbers[found.lastHeaderIdx]!,
    headers: idx.map((i) => (headers[i] === '' || PLACEHOLDER.test(headers[i]!) ? `col_${i + 1}` : headers[i]!)),
    placeholderCols: placeholderCols.map((i) => idx.indexOf(i)).filter((i) => i >= 0),
    rows: rows.map((r) => ({ rowNo: r.rowNo, values: idx.map((i) => r.values[i] ?? null) })),
    rowsRead: rows.length,
  };
}

export async function readXlsx(buf: Buffer): Promise<RawSheet[]> {
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(Readable.from(buf), { sharedStrings: 'cache', hyperlinks: 'ignore', styles: 'ignore', worksheets: 'emit' });
  const out: RawSheet[] = [];
  for await (const ws of reader) {
    const sheet = ws as unknown as AsyncIterable<{ number: number; values: unknown[] }> & { name?: string; state?: string };
    const all: unknown[][] = [];
    const nums: number[] = [];
    for await (const row of sheet) {
      all.push(trimRow((row.values as unknown[]).slice(1).map(cellValue)));
      nums.push(row.number);
    }
    out.push(shapeSheet(sheet.name ?? `Sheet${out.length + 1}`, all, nums));
  }
  return out;
}

export function readCsv(buf: Buffer, name: string): RawSheet[] {
  // UTF-8 (with/without BOM) or Windows-1252
  let text = buf.toString('utf8');
  if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf);
  text = text.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const counts: [string, number][] = [[',', 0], [';', 0], ['\t', 0]].map(([d]) => [d as string, firstLine.split(d as string).length]);
  const delimiter = counts.sort((a, b) => b[1] - a[1])[0]![0];
  const rows = parseCsv(text, { delimiter, relax_column_count: true, skip_empty_lines: false, bom: true }) as string[][];
  const all = rows.map((r) => trimRow(r.map(cellValue)));
  return [shapeSheet(name.replace(/\.(csv|tsv|txt)$/i, ''), all, all.map((_, i) => i + 1))];
}

export interface ReadFile {
  file: string;
  sheets: RawSheet[];
}

export async function readAny(name: string, buf: Buffer): Promise<ReadFile[]> {
  const lower = name.toLowerCase();
  if (lower.endsWith('.xlsm') || lower.endsWith('.xlsb')) throw new Error('Macro-enabled workbooks are not accepted. Save as .xlsx.');
  if (lower.endsWith('.xls')) throw new Error('Older .xls files are not supported here. Open it in Excel and save as .xlsx, then upload again.');
  if (lower.endsWith('.zip')) {
    const files = unzipSync(new Uint8Array(buf));
    const out: ReadFile[] = [];
    for (const [n, data] of Object.entries(files)) {
      if (/^__MACOSX|\/$|\.DS_Store$/.test(n) || !/\.(xlsx|csv|tsv)$/i.test(n)) continue;
      out.push(...(await readAny(n.split('/').pop()!, Buffer.from(data))));
    }
    return out;
  }
  if (lower.endsWith('.xlsx')) {
    if (buf.subarray(0, 4).toString('hex') !== '504b0304') throw new Error('This file is not a valid .xlsx (or is password-protected).');
    return [{ file: name, sheets: await readXlsx(buf) }];
  }
  if (/\.(csv|tsv|txt)$/i.test(lower)) return [{ file: name, sheets: readCsv(buf, name) }];
  throw new Error(`Unsupported file type: ${name}`);
}
