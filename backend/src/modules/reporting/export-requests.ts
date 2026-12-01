import ExcelJS from 'exceljs';
import type { Ctx } from '../../platform/context.js';
import type { Db } from '../../platform/db.js';
import { AppError, ErrorCode, badRequest, forbidden, notFound } from '../../platform/errors.js';
import { enqueue } from '../../platform/jobs.js';
import { RoleInfo } from '../../contracts/roles.js';
import { eatStamp } from '../../utils/conventions.js';
import { audit } from '../audit/audit.service.js';
import { blobStore, decryptBlob } from '../../platform/storage.js';
import { storeGenerated } from '../files/files.service.js';
import { can, scopeFor } from '../iam/permissions.js';
import { notify } from '../notifications/notifications.service.js';
import * as engine from '../workflow/engine.js';
import { canView, getDataset, type DatasetDef } from './datasets.js';
import { findRule, type RequestFacts } from './download-rules.js';
import { ExportFormat, ExportMeta, MAX_EXPORT_ROWS, Orientation, SYNC_ROW_LIMIT, buildCsv, buildExport, buildPdf, buildXlsx, defaultOrientation, describeFilters } from './exports.js';
import { QueryInput, QueryResult, runQuery } from './query.js';

/**
 * Downloads (issue #38): the user previews, asks, and collects the file once it is released, either
 * by a download rule or by the approval workflow "Download a report" (document type EXP).
 * The file is built when it is asked for, so the approver releases exactly what was requested.
 */
export const DOWNLOAD_HOURS = 24;
const PREVIEW_ROWS = 50;
const MIME: Record<ExportFormat, string> = { csv: 'text/csv; charset=utf-8', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pdf: 'application/pdf' };

/** The departments this user may export for. With more than one, they say which a request is for. */
const departmentsOf = (ctx: Ctx) => scopeFor(ctx.user, 'reporting.dataset.export').departmentIds;

function departmentFor(ctx: Ctx, chosen: string | null | undefined) {
  const all = departmentsOf(ctx);
  if (chosen && !all.includes(chosen)) throw forbidden('You can only request a download for your own department');
  return { all, id: chosen ?? (all.length === 1 ? all[0]! : null) };
}

function datasetFor(ctx: Ctx, key: string): DatasetDef {
  if (!can(ctx.user, 'reporting.dataset.export')) throw forbidden('You do not have permission to export');
  const ds = getDataset(key);
  if (!ds) throw notFound('Dataset');
  if (!canView(ds, ctx.user)) throw forbidden();
  return ds;
}

/** What download rules and approval routes are matched against. */
const factsFor = (ctx: Ctx, ds: DatasetDef, format: string, rows: number, personalData: boolean, departmentId: string | null): RequestFacts =>
  ({ userId: ctx.user.id, roles: ctx.user.roles, departmentIds: departmentId ? [departmentId] : [], dataset: ds.key, module: ds.module, format, rows, personalData });

/** Run the query as this user and work out what a request for it would involve. */
async function examine(db: Db, ctx: Ctx, input: QueryInput, format: ExportFormat, chosen?: string | null) {
  const ds = datasetFor(ctx, input.dataset);
  const result = await runQuery(db, ctx, { ...input, group_by: undefined, aggregates: undefined, page: 1, page_size: PREVIEW_ROWS });
  if (result.total > MAX_EXPORT_ROWS) throw badRequest(`This selection has ${result.total} rows; narrow the filters to at most ${MAX_EXPORT_ROWS}.`);
  // masked values are not personal data; it counts only when this user would receive them unmasked
  const personalData = can(ctx.user, 'reporting.dataset.export_pii') && result.columns.some((c) => ds.columns.find((d) => d.key === c.key)?.mask === 'pii');
  const department = departmentFor(ctx, chosen);
  const facts = factsFor(ctx, ds, format, result.total, personalData, department.id);
  const rule = await findRule(db, facts);
  // the approver depends on the department, so it must be known unless a rule releases the file anyway
  return { ds, result, facts, rule, department, needsDepartment: !rule && !department.id && department.all.length > 1 };
}

/** What the approval engine routes on. */
export function snapshotAttrs(facts: Pick<RequestFacts, 'dataset' | 'personalData' | 'rows' | 'roles'>) {
  return { dataset: facts.dataset, personalData: facts.personalData, rows: facts.rows, requesterRoles: facts.roles };
}

/** Who would have to approve, in words, from the route that would be used. */
async function approvalSteps(db: Db, facts: RequestFacts) {
  const route = await engine.selectRoute(db, 'EXP', { documentNo: '', title: '', initiatorId: facts.userId, departmentId: facts.departmentIds[0] ?? null, attrs: snapshotAttrs(facts) });
  const steps: { name: string; approver_roles: string[] }[] = await db('workflow.step').where({ route_id: route.id }).orderBy(['seq', 'name']);
  return steps.map((s) => ({ name: s.name, roles: s.approver_roles.map((r) => RoleInfo[r as keyof typeof RoleInfo]?.name ?? r) }));
}

/** What a spreadsheet cell shows. */
function cellText(v: ExcelJS.CellValue, numFmt?: string): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return numFmt?.includes('hh') ? v.toISOString().slice(0, 16).replace('T', ' ') : v.toISOString().slice(0, 10);
  if (typeof v === 'number' && numFmt?.includes('0.00')) return v.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return String(v);
}

/** The first rows laid out as the chosen format will have them, built by the same code as the real file. */
async function sampleFile(ds: DatasetDef, ctx: Ctx, input: QueryInput, result: QueryResult, format: ExportFormat, orientation: Orientation) {
  if (format === 'csv') return { text: buildCsv(result).toString('utf8') };
  const meta: ExportMeta = { title: ds.label, reference: 'PREVIEW', userName: ctx.user.fullName, filtersText: describeFilters(input, ds), asAt: input.as_at, generatedAt: new Date(), preview: true, orientation };
  if (format === 'pdf') return { pdf: (await buildPdf(result, meta)).toString('base64') };
  const book = new ExcelJS.Workbook();
  await book.xlsx.load((await buildXlsx(result, meta)) as unknown as ArrayBuffer);
  const sheets = book.worksheets.map((ws) => {
    const rows: string[][] = [];
    ws.eachRow({ includeEmpty: true }, (row) => rows.push(Array.from({ length: ws.columnCount }, (_, i) => cellText(row.getCell(i + 1).value, row.getCell(i + 1).numFmt || ws.getColumn(i + 1).numFmt))));
    return { name: ws.name, rows };
  });
  return { sheets };
}

/**
 * What asking would get: the start of the file, and whether it needs approval. Creates no file,
 * request, export log entry or reference number; PDF pages are stamped as a preview. As on any
 * list, seeing unmasked personal data is still written to the audit trail.
 */
export async function previewExport(db: Db, ctx: Ctx, input: QueryInput, format: ExportFormat, orientation?: Orientation, departmentId?: string | null) {
  const { ds, result, facts, rule, department, needsDepartment } = await examine(db, ctx, input, format, departmentId);
  const choices: { id: string; name: string }[] = department.all.length > 1 ? await db('core.org_unit').whereIn('id', department.all).orderBy('name').select('id', 'name') : [];
  const usual = defaultOrientation(result.columns.length);
  const page = orientation ?? usual;
  return {
    columns: result.columns, total: result.total, shown: result.rows.length, totals: result.totals, personalData: facts.personalData,
    released: rule?.name ?? null, approval: rule || needsDepartment ? [] : await approvalSteps(db, facts), orientation: page, defaultOrientation: usual,
    departments: choices, departmentId: department.id, needsDepartment,
    file: await sampleFile(ds, ctx, input, result, format, page),
  };
}

export async function createExportRequest(db: Db, ctx: Ctx, input: { query: QueryInput; format: ExportFormat; purpose: string; orientation?: Orientation; departmentId?: string | null }) {
  const { result, facts, rule, needsDepartment } = await examine(db, ctx, input.query, input.format, input.departmentId);
  if (needsDepartment) throw badRequest('Choose which department this download is for');
  const query = { ...input.query, group_by: undefined, aggregates: undefined, page: 1 };
  const [row] = await db('reporting.export_request').insert({
    user_id: ctx.user.id, department_id: facts.departmentIds[0] ?? null, dataset: facts.dataset, query: JSON.stringify(query), format: input.format,
    orientation: input.format === 'pdf' ? (input.orientation ?? defaultOrientation(result.columns.length)) : null,
    purpose: input.purpose, row_count: result.total, personal_data: facts.personalData, rule_id: rule?.id ?? null, rule_name: rule?.name ?? null,
  }).returning('id');
  const large = result.total > SYNC_ROW_LIMIT;
  if (!large) await prepareExport(db, ctx, row.id);
  return { id: row.id as string, large };
}

/** Build the file, then release it (a rule covers it) or send it for approval. */
export async function prepareExport(db: Db, ctx: Ctx, id: string): Promise<void> {
  const r = await db('reporting.export_request').where({ id }).forUpdate().first();
  if (!r || r.status !== 'preparing' || r.file_id) return;
  const built = await buildExport(db, ctx, r.query as QueryInput, r.format as ExportFormat, { background: r.row_count > SYNC_ROW_LIMIT, orientation: r.orientation ?? undefined });
  // gated: only `downloadExport` serves it, once it is released
  const fileId = await storeGenerated(db, r.user_id, built.filename, MIME[r.format as ExportFormat], built.data, { gated: true });
  await db('reporting.export_request').where({ id }).update({ file_id: fileId, file_name: built.filename, request_no: built.reference, row_count: built.rows, updated_at: db.fn.now() });
  // the rows may have grown since the rule was matched
  const rule = r.rule_id ? await findRule(db, factsFor(ctx, getDataset(r.dataset)!, r.format, built.rows, r.personal_data, r.department_id)) : null;
  if (rule) {
    await db('reporting.export_request').where({ id }).update({ rule_id: rule.id, rule_name: rule.name });
    await release(db, id);
  } else {
    await db('reporting.export_request').where({ id }).update({ rule_id: null, rule_name: null });
    await engine.submit(db, ctx, 'EXP', id);
  }
}

/** The file may now be collected, for a limited time. */
export async function release(db: Db, id: string): Promise<void> {
  const expires = new Date(Date.now() + DOWNLOAD_HOURS * 3600_000);
  const [r] = await db('reporting.export_request').where({ id }).update({ status: 'ready', expires_at: expires, updated_at: db.fn.now() }).returning('*');
  await notify(db, { userIds: [r.user_id], eventType: 'export_ready', vars: { dataset: getDataset(r.dataset)?.label ?? r.dataset, format: r.format, rows: r.row_count, expires: eatStamp(expires) }, link: '/exports' });
}

const expired = (r: Record<string, any>) => r.status === 'ready' && !!r.expires_at && new Date(r.expires_at).getTime() < Date.now();

async function views(db: Db, rows: Record<string, any>[]) {
  const ids = rows.map((r) => r.id);
  const instances: { id: string; document_id: string; state: string; step: string | null }[] = ids.length
    ? await db('workflow.instance as i').leftJoin('workflow.pending_step as p', (j) => j.on('p.instance_id', 'i.id').onNull('p.completed_at'))
      .leftJoin('workflow.step as s', 's.id', 'p.step_id').where('i.document_type', 'EXP').whereIn('i.document_id', ids).orderBy('i.started_at')
      .select('i.id', 'i.document_id', 'i.state', 's.name as step')
    : [];
  return rows.map((r) => {
    const inst = instances.filter((i) => i.document_id === r.id).at(-1);
    return {
      id: r.id, requestNo: r.request_no, dataset: r.dataset, datasetLabel: getDataset(r.dataset)?.label ?? r.dataset, format: r.format, orientation: r.orientation, purpose: r.purpose, rows: r.row_count,
      status: expired(r) ? 'expired' : r.status, releasedBy: r.rule_name, instanceId: inst?.id ?? null, waitingOn: r.status === 'in_approval' ? (inst?.step ?? null) : null,
      // nobody is eligible to approve until the Head of AMU assigns someone (the exception queue)
      noApprover: r.status === 'in_approval' && inst?.state === 'exception',
      decisionNote: r.decision_note, error: r.error, expiresAt: r.expires_at, createdAt: r.created_at,
    };
  });
}

export const listExportRequests = async (db: Db, ctx: Ctx) => views(db, await db('reporting.export_request').where({ user_id: ctx.user.id }).orderBy('created_at', 'desc').limit(50));

async function mine(db: Db, ctx: Ctx, id: string) {
  const r = await db('reporting.export_request').where({ id, user_id: ctx.user.id }).first();
  if (!r) throw notFound('Download request');
  return r;
}

export const getExportRequest = async (db: Db, ctx: Ctx, id: string) => (await views(db, [await mine(db, ctx, id)]))[0]!;

/** Only the requester, only while released, and only while they may still export that report. */
export async function downloadExport(db: Db, ctx: Ctx, id: string) {
  const r = await mine(db, ctx, id);
  if (expired(r) || r.status === 'expired') throw new AppError(410, 'The time to download this has passed. Request it again.', 'EXPIRED');
  if (r.status !== 'ready' || !r.file_id) throw new AppError(409, 'This download has not been released', ErrorCode.INVALID_STATE);
  datasetFor(ctx, r.dataset);
  if (r.personal_data && !can(ctx.user, 'reporting.dataset.export_pii')) throw forbidden('You no longer have permission for the personal data in this file');
  const f = await db('platform.file').where({ id: r.file_id }).first();
  if (!f) throw notFound('File');
  const data = decryptBlob(await blobStore().get(f.storage_key), f.id);
  await audit(db, ctx, { action: 'export', objectType: 'export_request', objectId: id, documentNo: r.request_no, reason: `downloaded ${r.dataset}.${r.format}` });
  return { name: f.original_name as string, mime: f.mime as string, data };
}

/** Large requests are prepared by the job queue; call after the request is committed. */
export const enqueuePreparation = (id: string) => enqueue('reporting.export', { requestId: id });

/** Give up on a request that could not be prepared, and tell the person waiting for it. */
export async function markFailed(db: Db, id: string, error: unknown): Promise<void> {
  const [r] = await db('reporting.export_request').where({ id, status: 'preparing' }).update({ status: 'failed', error: String((error as Error).message ?? error).slice(0, 500), updated_at: db.fn.now() }).returning('*');
  if (r) await notifyFailed(db, r.user_id, r.dataset, r.format);
}

const notifyFailed = (db: Db, userId: string, dataset: string, format: string) =>
  notify(db, { userIds: [userId], eventType: 'export_failed', vars: { dataset: getDataset(dataset)?.label ?? dataset, format }, link: '/exports' });

/** A job queued before downloads needed approval: it cannot be finished, so close it and say so. */
export async function abandonLegacyExport(db: Db, jobId: string): Promise<void> {
  const [job] = await db('reporting.export_job').where({ id: jobId }).whereIn('status', ['queued', 'running'])
    .update({ status: 'failed', error: 'Downloads now need to be requested', finished_at: db.fn.now() }).returning('*');
  if (job) await notifyFailed(db, job.user_id, job.dataset, job.format);
}

export async function expireExports(db: Db): Promise<void> {
  await db('reporting.export_request').where({ status: 'ready' }).where('expires_at', '<', db.fn.now()).update({ status: 'expired', updated_at: db.fn.now() });
}

/** Requests that can no longer be collected keep their record, not their file. */
export async function purgeUncollected(db: Db): Promise<number> {
  const rows: { id: string; file_id: string; storage_key: string }[] = await db('reporting.export_request as r').join('platform.file as f', 'f.id', 'r.file_id')
    .whereIn('r.status', ['returned', 'rejected', 'cancelled', 'failed', 'expired']).select('r.id', 'r.file_id', 'f.storage_key');
  for (const r of rows) {
    await blobStore().del(r.storage_key); // first: if what follows fails, the next run finds the row again
    await db.transaction(async (trx) => {
      await trx('reporting.export_request').where({ id: r.id }).update({ file_id: null });
      await trx('platform.file').where({ id: r.file_id }).del();
    });
  }
  return rows.length;
}
