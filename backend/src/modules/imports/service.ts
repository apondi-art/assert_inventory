import ExcelJS from 'exceljs';
import type { Ctx } from '../../platform/context.js';
import type { Db } from '../../platform/db.js';
import { AppError, ErrorCode, badRequest, forbidden, invalidState, notFound } from '../../platform/errors.js';
import { toDateOnly } from '../../utils/conventions.js';
import { audit } from '../audit/audit.service.js';
import { nextNumber } from '../core/core.service.js';
import { can } from '../iam/permissions.js';
import { notify } from '../notifications/notifications.service.js';
import { blobStore, decryptBlob, encryptBlob } from '../../platform/storage.js';
import { sha256 } from '../../platform/crypto.js';
import crypto from 'node:crypto';
import { ImportEnv, Importer, RowIssue, autoMap, coerce, getImporter, listImporters, suggestRegister } from './registry.js';
import { readAny } from './reader.js';

const ALLOWED_EXT = /\.(xlsx|csv|tsv|txt|zip)$/i;
const MAX_FILE = 50 * 1024 * 1024;

// ── upload ──
export async function createBatch(db: Db, ctx: Ctx, files: { name: string; buffer: Buffer }[], opts: { commitMode?: 'all_or_nothing' | 'per_sheet'; departmentId?: string | null } = {}) {
  if (!files.length) throw badRequest('Upload at least one file');
  let total = 0;
  for (const f of files) {
    if (!ALLOWED_EXT.test(f.name)) throw new AppError(415, `${f.name}: only .xlsx, .csv, .tsv and .zip files are accepted (no macro-enabled or password-protected files)`, ErrorCode.VALIDATION_ERROR);
    if (f.buffer.length > MAX_FILE) throw new AppError(413, `${f.name} is over the 50 MB limit`, 'PAYLOAD_TOO_LARGE');
    total += f.buffer.length;
  }
  if (total > 200 * 1024 * 1024) throw new AppError(413, 'An upload can be at most 200 MB in total', 'PAYLOAD_TOO_LARGE');
  if (opts.commitMode === 'per_sheet' && !can(ctx.user, 'imports.batch.validate_post')) throw forbidden('Only the AMU can commit sheet by sheet');
  const batchNo = await nextNumber(db, 'IMPORT', { YEAR: new Date().getUTCFullYear() });
  const [b] = await db('imports.batch').insert({ batch_no: batchNo, user_id: ctx.user.id, department_id: opts.departmentId ?? null, commit_mode: opts.commitMode ?? 'all_or_nothing' }).returning('*');
  for (const f of files) {
    const fid = crypto.randomUUID();
    const key = `imports/${b.id}/${crypto.randomBytes(12).toString('hex')}`;
    await blobStore().put(key, encryptBlob(f.buffer, fid), 'application/octet-stream');
    await db('platform.file').insert({ id: fid, storage_key: key, original_name: f.name.replace(/[^\w.\- ]+/g, '_'), mime: 'application/octet-stream', size_bytes: f.buffer.length, sha256: sha256(f.buffer), uploaded_by: ctx.user.id });
    await db('imports.file').insert({ batch_id: b.id, file_id: fid, name: f.name });
  }
  await audit(db, ctx, { action: 'import', objectType: 'import_batch', objectId: b.id, documentNo: batchNo, reason: `uploaded ${files.length} file(s)`, after: { files: files.map((f) => f.name) } });
  return { id: b.id as string, batchNo, totalBytes: total };
}

/** Read every file of a batch into sheets + parsed rows, suggest a register for each sheet and auto-map columns. */
export async function readBatch(db: Db, batchId: string) {
  const files = await db('imports.file as f').join('platform.file as pf', 'pf.id', 'f.file_id').where('f.batch_id', batchId).select('f.id', 'f.name', 'pf.storage_key', 'pf.id as file_id');
  const issues: string[] = [];
  for (const f of files) {
    let read;
    try {
      const blob = decryptBlob(await blobStore().get(f.storage_key), f.file_id);
      read = await readAny(f.name, blob);
    } catch (err) {
      issues.push(`${f.name}: ${(err as Error).message}`);
      continue;
    }
    for (const rf of read) {
      for (const sh of rf.sheets) {
        if (!sh.headers.length) { issues.push(`${rf.file} / ${sh.name}: no header row found; skipped`); continue; }
        const sugg = suggestRegister(sh.name, sh.headers);
        const imp = sugg ? getImporter(sugg.code) : undefined;
        const mapping = imp ? autoMap(imp, sh.headers) : Object.fromEntries(sh.headers.map((h) => [h, null]));
        const [row] = await db('imports.sheet').insert({
          batch_id: batchId, import_file_id: f.id, sheet_name: rf.file === f.name ? sh.name : `${rf.file} / ${sh.name}`, suggested_register: sugg?.code ?? null, register_code: sugg && sugg.score >= 0.7 ? sugg.code : null,
          header_row: sh.headerRow, headers: JSON.stringify(sh.headers), mapping: JSON.stringify(mapping), rows_read: sh.rowsRead, status: 'read',
        }).returning('id');
        for (let i = 0; i < sh.rows.length; i += 500) {
          const chunk = sh.rows.slice(i, i + 500).map((r) => ({ sheet_id: row.id, row_no: r.rowNo, data: JSON.stringify(Object.fromEntries(sh.headers.map((h, ci) => [h, r.values[ci] instanceof Date ? (r.values[ci] as Date).toISOString() : r.values[ci] ?? null]))) }));
          if (chunk.length) await db('imports.row').insert(chunk).onConflict(['sheet_id', 'row_no']).ignore();
        }
        void row;
      }
    }
  }
  await db('imports.batch').where({ id: batchId }).update({ status: 'mapped', summary: JSON.stringify({ readIssues: issues }) });
  return getBatch(db, batchId);
}

export async function getBatch(db: Db, id: string) {
  const b = await db('imports.batch').where({ id }).first();
  if (!b) throw notFound('Import batch');
  const sheets = await db('imports.sheet as s').join('imports.file as f', 'f.id', 's.import_file_id').where('s.batch_id', id).orderBy(['f.name', 's.created_at'])
    .select('s.*', 'f.name as file_name');
  return {
    id: b.id, batchNo: b.batch_no, status: b.status, commitMode: b.commit_mode, summary: b.summary, createdAt: b.created_at, committedAt: b.committed_at, userId: b.user_id,
    sheets: sheets.map((s) => ({
      id: s.id, fileName: s.file_name, name: s.sheet_name, registerCode: s.register_code, suggestedRegister: s.suggested_register, headerRow: s.header_row, headers: s.headers, mapping: s.mapping,
      skipped: s.skipped, rowsRead: s.rows_read, rowsValid: s.rows_valid, rowsWarning: s.rows_warning, rowsError: s.rows_error, status: s.status,
    })),
  };
}

async function assertBatchAccess(db: Db, ctx: Ctx, id: string) {
  const b = await db('imports.batch').where({ id }).first();
  if (!b) throw notFound('Import batch');
  if (b.user_id !== ctx.user.id && !can(ctx.user, 'imports.batch.validate_post')) throw notFound('Import batch');
  return b;
}
export const getBatchFor = async (db: Db, ctx: Ctx, id: string) => { await assertBatchAccess(db, ctx, id); return getBatch(db, id); };

export async function listBatches(db: Db, ctx: Ctx) {
  return db('imports.batch as b').join('iam.users as u', 'u.id', 'b.user_id').modify((q) => { if (!can(ctx.user, 'imports.batch.validate_post')) q.where('b.user_id', ctx.user.id); })
    .select('b.id', 'b.batch_no', 'b.status', 'b.created_at', 'b.summary', 'u.full_name as user_name').orderBy('b.created_at', 'desc').limit(100);
}

/** Confirm or correct the register and the column mapping for one sheet. */
export async function mapSheet(db: Db, ctx: Ctx, batchId: string, sheetId: string, input: { registerCode?: string | null; mapping?: Record<string, string | null>; skipped?: boolean; saveAs?: string }) {
  const b = await assertBatchAccess(db, ctx, batchId);
  if (!['mapped', 'validated'].includes(b.status)) throw invalidState(`This batch is ${b.status}`);
  const s = await db('imports.sheet').where({ id: sheetId, batch_id: batchId }).first();
  if (!s) throw notFound('Sheet');
  const reg = input.registerCode === undefined ? s.register_code : input.registerCode;
  const imp = reg ? getImporter(reg) : undefined;
  if (reg && !imp) throw badRequest(`Unknown register ${reg}`);
  if (imp?.permission && !can(ctx.user, imp.permission)) throw forbidden(`You cannot import ${imp.label}`);
  let mapping = input.mapping ?? s.mapping;
  if (input.registerCode !== undefined && !input.mapping && imp) mapping = autoMap(imp, s.headers);
  await db('imports.sheet').where({ id: sheetId }).update({ register_code: reg ?? null, mapping: JSON.stringify(mapping), skipped: input.skipped ?? s.skipped, status: 'mapped', rows_valid: 0, rows_error: 0, rows_warning: 0 });
  if (input.saveAs && reg) await db('imports.saved_mapping').insert({ user_id: ctx.user.id, register_code: reg, name: input.saveAs, mapping: JSON.stringify(mapping) }).onConflict(['user_id', 'register_code', 'name']).merge({ mapping: JSON.stringify(mapping) });
  await db('imports.batch').where({ id: batchId }).update({ status: 'mapped' });
}

export const savedMappings = (db: Db, ctx: Ctx, register: string) => db('imports.saved_mapping').where({ user_id: ctx.user.id, register_code: register }).orderBy('name');

// ── dry run ──
const addIssue = (issues: { row: number; col?: string; severity: string; message: string }[], row: number, i: RowIssue) => issues.push({ row, col: i.col, severity: i.severity, message: i.message });

export async function dryRun(db: Db, ctx: Ctx, batchId: string) {
  const b = await assertBatchAccess(db, ctx, batchId);
  if (!['mapped', 'validated'].includes(b.status)) throw invalidState(`This batch is ${b.status}`);
  const sheets = await db('imports.sheet').where({ batch_id: batchId, skipped: false });
  const batchValues = new Map<string, Set<string>>();
  // dependency order: references to other sheets of the same batch pass validation
  const ordered = orderByDependency(sheets);
  let totals = { read: 0, valid: 0, warning: 0, error: 0 };
  await db.transaction(async (trx) => {
    for (const sh of ordered) {
      await trx('imports.row_issue').where({ sheet_id: sh.id }).del();
      const imp = sh.register_code ? getImporter(sh.register_code) : undefined;
      if (!imp) {
        await trx('imports.row_issue').insert({ sheet_id: sh.id, row_no: 0, severity: 'error', message: 'Choose which register this sheet belongs to, or skip it' });
        await trx('imports.sheet').where({ id: sh.id }).update({ rows_error: 1, status: 'read' });
        totals.error++;
        continue;
      }
      const res = await validateSheet(trx, ctx, imp, sh, batchValues, b);
      await trx('imports.sheet').where({ id: sh.id }).update({ rows_valid: res.valid, rows_warning: res.warning, rows_error: res.error, rows_read: res.read, status: 'validated' });
      totals = { read: totals.read + res.read, valid: totals.valid + res.valid, warning: totals.warning + res.warning, error: totals.error + res.error };
    }
    await trx('imports.batch').where({ id: batchId }).update({ status: 'validated', summary: JSON.stringify({ ...(b.summary ?? {}), ...totals, sheets: sheets.length }) });
  });
  await audit(db, ctx, { action: 'import', objectType: 'import_batch', objectId: batchId, documentNo: b.batch_no, reason: 'dry run', after: totals });
  return { ...totals, sheets: sheets.length };
}

function orderByDependency<T extends { register_code: string | null }>(sheets: T[]): T[] {
  const present = new Set(sheets.map((s) => s.register_code).filter(Boolean) as string[]);
  const out: T[] = [];
  const done = new Set<string>();
  const visit = (s: T, stack: string[]) => {
    if (out.includes(s)) return;
    const imp = s.register_code ? getImporter(s.register_code) : undefined;
    for (const dep of imp?.dependsOn ?? []) {
      if (!present.has(dep) || stack.includes(dep)) continue;
      for (const d of sheets.filter((x) => x.register_code === dep)) visit(d, [...stack, dep]);
    }
    out.push(s);
    if (s.register_code) done.add(s.register_code);
  };
  for (const s of sheets) visit(s, []);
  return out;
}

async function validateSheet(trx: Db, ctx: Ctx, imp: Importer, sh: Record<string, any>, batchValues: Map<string, Set<string>>, batch: Record<string, any>) {
  const mapping = sh.mapping as Record<string, string | null>;
  const rows = await trx('imports.row').where({ sheet_id: sh.id }).orderBy('row_no');
  const colBy = new Map(imp.columns.map((c) => [c.key, c]));
  const headerOf = new Map(Object.entries(mapping).filter(([, v]) => v).map(([h, k]) => [k as string, h]));
  const issues: { row: number; col?: string; severity: string; message: string }[] = [];
  const seenUnique = new Map<string, Map<string, number>>();
  let valid = 0, warning = 0, error = 0;

  // required columns that no header maps to
  for (const c of imp.columns) if (c.required && !c.computed && !headerOf.has(c.key)) issues.push({ row: 0, col: c.label, severity: 'error', message: `Required column "${c.label}" is not mapped to any header` });
  const unmappedBlocking = issues.length;

  for (const r of rows) {
    const rowIssues: RowIssue[] = [];
    const clean: Record<string, unknown> = {};
    const data = r.data as Record<string, unknown>;
    for (const [h, key] of Object.entries(mapping)) {
      if (!key) continue;
      const c = colBy.get(key)!;
      const raw = data[h];
      if (c.computed) {
        if (raw !== null && raw !== undefined && raw !== '') rowIssues.push({ col: h, severity: 'warning', message: `"${c.label}" is calculated by the system; the figure in the file is ignored` });
        continue;
      }
      const { value, issue } = coerce(typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(raw) ? new Date(raw) : raw, c);
      if (issue) rowIssues.push({ col: h, severity: 'error', message: issue });
      if (c.required && (value === null || value === undefined) && !issue) rowIssues.push({ col: h, severity: 'error', message: `${c.label} is required` });
      clean[key] = value;
      if (c.unique && value !== null && value !== undefined) {
        const m = seenUnique.get(key) ?? seenUnique.set(key, new Map()).get(key)!;
        const k = String(value).toLowerCase();
        if (m.has(k)) rowIssues.push({ col: h, severity: 'error', message: `${c.label} "${value}" duplicates row ${m.get(k)} in this file` });
        else m.set(k, r.row_no);
      }
    }
    // scope: department users import only their own department's rows
    if (imp.departmentOf) {
      const dept = await imp.departmentOf(clean);
      if (dept && !can(ctx.user, 'imports.batch.create', { departmentId: dept })) rowIssues.push({ severity: 'error', message: 'This row belongs to a department outside your scope' });
    }
    if (!rowIssues.some((i) => i.severity === 'error') && imp.validateRow) {
      const env: ImportEnv = { ctx, batch: { id: batch.id, batchNo: batch.batch_no }, sheetId: sh.id, rowNo: r.row_no, batchValues };
      try { rowIssues.push(...(await imp.validateRow(trx as never, clean, env))); } catch (e) { rowIssues.push({ severity: 'error', message: (e as Error).message }); }
    }
    for (const i of rowIssues) addIssue(issues, r.row_no, i);
    const hasErr = rowIssues.some((i) => i.severity === 'error') || unmappedBlocking > 0;
    const hasWarn = rowIssues.some((i) => i.severity === 'warning');
    await trx('imports.row').where({ sheet_id: sh.id, row_no: r.row_no }).update({ status: hasErr ? 'error' : hasWarn ? 'warning' : 'valid' });
    if (hasErr) error++; else if (hasWarn) warning++; else valid++;
    // remember values for later sheets in the batch
    for (const [k, v] of Object.entries(clean)) {
      if (v === null || v === undefined) continue;
      const set = batchValues.get(`${imp.register}.${k}`) ?? batchValues.set(`${imp.register}.${k}`, new Set()).get(`${imp.register}.${k}`)!;
      set.add(String(v).toLowerCase());
    }
  }
  for (let i = 0; i < issues.length; i += 500) {
    await trx('imports.row_issue').insert(issues.slice(i, i + 500).map((x) => ({ sheet_id: sh.id, row_no: x.row, col_name: x.col ?? null, severity: x.severity, message: x.message })));
  }
  return { read: rows.length, valid, warning, error: error + (unmappedBlocking && !rows.length ? unmappedBlocking : 0) };
}

export async function listIssues(db: Db, ctx: Ctx, batchId: string, sheetId: string, page = 1, pageSize = 100) {
  await assertBatchAccess(db, ctx, batchId);
  const base = db('imports.row_issue').where({ sheet_id: sheetId });
  const [{ count }] = (await base.clone().count({ count: '*' })) as unknown as { count: string }[];
  const rows = await base.clone().orderBy(['row_no', 'id']).limit(pageSize).offset((page - 1) * pageSize);
  return { data: rows.map((r) => ({ row: r.row_no, column: r.col_name, severity: r.severity, message: r.message })), total: Number(count), page, pageSize };
}

/** Excel error report in the original layout: errors highlighted, one "Issues" column. Departments fix and re-upload failed rows. */
export async function errorReport(db: Db, ctx: Ctx, batchId: string): Promise<Buffer> {
  const b = await assertBatchAccess(db, ctx, batchId);
  const sheets = await db('imports.sheet').where({ batch_id: batchId });
  const wb = new ExcelJS.Workbook();
  const sum = wb.addWorksheet('Summary');
  sum.addRows([['Batch', b.batch_no], ['Sheets', sheets.length], []]);
  sum.addRow(['Sheet', 'Register', 'Rows read', 'Valid', 'Warnings', 'Errors']).font = { bold: true };
  for (const s of sheets) sum.addRow([s.sheet_name, s.register_code ?? '—', s.rows_read, s.rows_valid, s.rows_warning, s.rows_error]);
  sum.columns = [{ width: 36 }, { width: 14 }, { width: 12 }, { width: 10 }, { width: 10 }, { width: 10 }];
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.sheet_name.slice(0, 31).replace(/[\\/*?:[\]]/g, '_'));
    const headers: string[] = s.headers;
    ws.addRow(['Row', ...headers, 'Issues']).font = { bold: true };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    const issues = await db('imports.row_issue').where({ sheet_id: s.id });
    const byRow = new Map<number, typeof issues>();
    for (const i of issues) (byRow.get(i.row_no) ?? byRow.set(i.row_no, []).get(i.row_no)!).push(i);
    for (const r of await db('imports.row').where({ sheet_id: s.id }).orderBy('row_no')) {
      const ri = byRow.get(r.row_no) ?? [];
      const row = ws.addRow([r.row_no, ...headers.map((h) => (r.data as Record<string, unknown>)[h] ?? null), ri.map((i) => `${i.severity === 'error' ? '✗' : '⚠'} ${i.col_name ? i.col_name + ': ' : ''}${i.message}`).join('\n')]);
      for (const i of ri) {
        const ci = i.col_name ? headers.indexOf(i.col_name) : -1;
        const cell = ci >= 0 ? row.getCell(ci + 2) : row.getCell(1);
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i.severity === 'error' ? 'FFFECACA' : 'FFFEF3C7' } };
      }
    }
    ws.getColumn(headers.length + 2).width = 60;
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ── commit / rollback ──
export async function commitBatch(db: Db, ctx: Ctx, batchId: string, opts: { sheetIds?: string[] } = {}) {
  const b = await assertBatchAccess(db, ctx, batchId);
  if (!can(ctx.user, 'imports.batch.validate_post') && b.user_id !== ctx.user.id) throw forbidden();
  if (!['validated', 'committing'].includes(b.status) && !(b.commit_mode === 'per_sheet' && b.status === 'committed')) throw invalidState('Run the dry run first and fix any errors');
  const all = await db('imports.sheet').where({ batch_id: batchId, skipped: false });
  const pending = orderByDependency(all.filter((s) => s.status !== 'committed'));
  if (b.commit_mode === 'all_or_nothing') {
    const bad = pending.filter((s) => s.rows_error > 0 || !s.register_code);
    if (bad.length) throw new AppError(409, `Fix the errors in ${bad.map((s) => s.sheet_name).join(', ')} first. The batch is saved all together or not at all.`, ErrorCode.INVALID_STATE);
  }
  const targets = pending.filter((s) => (b.commit_mode === 'all_or_nothing' || (s.rows_error === 0 && s.register_code)) && (!opts.sheetIds || opts.sheetIds.includes(s.id)));
  if (!targets.length) throw invalidState('No clean sheets to commit');
  const batchValues = new Map<string, Set<string>>();
  let committed = 0;
  await db.transaction(async (trx) => {
    for (const sh of targets) {
      const imp = getImporter(sh.register_code)!;
      const mapping = sh.mapping as Record<string, string | null>;
      const colBy = new Map(imp.columns.map((c) => [c.key, c]));
      for (const r of await trx('imports.row').where({ sheet_id: sh.id }).whereIn('status', ['valid', 'warning']).orderBy('row_no')) {
        const row: Record<string, unknown> = {};
        for (const [h, key] of Object.entries(mapping)) {
          if (!key) continue;
          const c = colBy.get(key)!;
          if (c.computed) continue;
          const raw = (r.data as Record<string, unknown>)[h];
          row[key] = coerce(typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(raw) ? new Date(raw) : raw, c).value;
        }
        const env: ImportEnv = { ctx, batch: { id: b.id, batchNo: b.batch_no }, sheetId: sh.id, rowNo: r.row_no, batchValues };
        const id = await imp.toDraft(trx as never, row, env);
        await trx('imports.row').where({ sheet_id: sh.id, row_no: r.row_no }).update({ status: 'committed', record_id: id });
        committed++;
      }
      await trx('imports.sheet').where({ id: sh.id }).update({ status: 'committed' });
    }
    const left = await trx('imports.sheet').where({ batch_id: batchId, skipped: false }).whereNot({ status: 'committed' }).count({ n: '*' }).first();
    await trx('imports.batch').where({ id: batchId }).update({ status: Number(left?.n ?? 0) === 0 ? 'committed' : 'validated', committed_at: trx.fn.now(), summary: JSON.stringify({ ...(b.summary ?? {}), committed }) });
    await audit(trx, ctx, { action: 'import', objectType: 'import_batch', objectId: batchId, documentNo: b.batch_no, reason: `committed ${committed} record(s)`, after: { committed, sheets: targets.map((t) => t.sheet_name) } });
  });
  await notify(db, { userIds: [b.user_id], eventType: 'import_finished', vars: { batchNo: b.batch_no, status: 'committed', summary: `${committed} record(s) were saved as drafts and now follow their normal approval route.` }, link: `/imports/${batchId}` });
  return { committed };
}

/** Cancel a committed batch that has not been approved yet, as a whole. */
export async function rollbackBatch(db: Db, ctx: Ctx, batchId: string) {
  const b = await assertBatchAccess(db, ctx, batchId);
  if (b.status === 'cancelled') return;
  await db.transaction(async (trx) => {
    if (b.status === 'committed') {
      for (const sh of await trx('imports.sheet').where({ batch_id: batchId, status: 'committed' })) {
        const imp = getImporter(sh.register_code);
        const ids = (await trx('imports.row').where({ sheet_id: sh.id, status: 'committed' }).select('record_id')).map((r) => r.record_id as string);
        if (!imp?.cancel) throw invalidState(`${imp?.label ?? sh.register_code} does not support cancelling an import`);
        await imp.cancel(trx as never, ids, ctx); // throws if any record was already approved
      }
    }
    await trx('imports.batch').where({ id: batchId }).update({ status: 'cancelled', cancelled_at: trx.fn.now() });
    await audit(trx, ctx, { action: 'reverse', objectType: 'import_batch', objectId: batchId, documentNo: b.batch_no, reason: 'batch cancelled' });
  });
}

// ── templates ──
export async function buildTemplate(register: string): Promise<{ name: string; data: Buffer }> {
  const imp = getImporter(register);
  if (!imp) throw notFound('Register');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(imp.label.slice(0, 31));
  const cols = imp.columns.filter((c) => !c.computed);
  ws.addRow(cols.map((c) => `${c.label}${c.required ? ' *' : ''}`)).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF062B40' } };
  cols.forEach((c, i) => { ws.getColumn(i + 1).width = Math.max(14, c.label.length + 4); if (c.type === 'date') ws.getColumn(i + 1).numFmt = 'yyyy-mm-dd'; });
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  const rm = wb.addWorksheet('Read me');
  rm.addRows([[`${imp.label} import template`], ['Columns marked * are required. Do not rename the header row.'], [], ['Column', 'Type', 'Required', 'Allowed values / notes']]);
  rm.getRow(4).font = { bold: true };
  for (const c of imp.columns) rm.addRow([c.label, c.type, c.required ? 'Yes' : 'No', c.computed ? 'Calculated by the system — leave blank' : (c.enumValues ?? []).join(', ')]);
  for (const line of imp.readme?.() ?? []) rm.addRow(line);
  rm.getColumn(1).width = 34; rm.getColumn(4).width = 70;
  return { name: `${imp.register}-import-template.xlsx`, data: Buffer.from(await wb.xlsx.writeBuffer()) };
}

export const importerList = (ctx: Ctx) => listImporters().filter((i) => !i.permission || can(ctx.user, i.permission)).map((i) => ({ register: i.register, label: i.label, module: i.module, columns: i.columns.map((c) => ({ key: c.key, label: c.label, type: c.type, required: !!c.required, computed: !!c.computed })), dependsOn: i.dependsOn ?? [] }));

export const _today = toDateOnly;
