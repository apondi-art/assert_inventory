import type { Ctx } from '../../platform/context.js';
import type { Db } from '../../platform/db.js';
import { AppError, ErrorCode, badRequest, forbidden, notFound } from '../../platform/errors.js';
import { can, scopeFor } from '../iam/permissions.js';
import { notify } from '../notifications/notifications.service.js';
import { enqueue } from '../../platform/jobs.js';
import { storeGenerated } from '../files/files.service.js';
import { QueryInput, querySchema, runQuery } from './query.js';
import { ExportFormat, SYNC_ROW_LIMIT, buildExport } from './exports.js';
import { getDataset } from './datasets.js';
import { eatStamp } from '../../utils/conventions.js';

// ── saved views ─────────────────────────────────────────────────────────────
export async function listViews(db: Db, ctx: Ctx, dataset: string) {
  const s = scopeFor(ctx.user, 'reporting.view.create');
  return db('reporting.saved_view as v').leftJoin('iam.users as u', 'u.id', 'v.owner_id').where('v.dataset', dataset).where((w) => {
    w.where('v.owner_id', ctx.user.id).orWhere('v.visibility', 'county');
    if (s.departmentIds.length) w.orWhere((d) => d.where('v.visibility', 'department').whereIn('v.department_id', s.departmentIds));
  }).select('v.id', 'v.name', 'v.visibility', 'v.department_id', 'v.definition', 'v.row_version', 'v.owner_id', 'u.full_name as owner_name').orderBy('v.name');
}

/** Where this user may share a view: the same grants `saveView` accepts. */
export function shareScope(ctx: Ctx) {
  const { countyWide, departmentIds } = scopeFor(ctx.user, 'reporting.view.create');
  return { countyWide, departmentIds };
}

export async function saveView(db: Db, ctx: Ctx, input: { dataset: string; name: string; visibility: 'personal' | 'department' | 'county'; departmentId?: string | null; definition: QueryInput }) {
  if (!getDataset(input.dataset)) throw notFound('Dataset');
  if (input.visibility === 'county' && !can(ctx.user, 'reporting.view.publish')) throw forbidden('Only the AMU can publish a view county-wide');
  let dept: string | null = null;
  if (input.visibility === 'department') {
    const s = scopeFor(ctx.user, 'reporting.view.create');
    dept = input.departmentId ?? s.departmentIds[0] ?? null;
    if (!dept || (!s.countyWide && !s.departmentIds.includes(dept))) throw forbidden('You can only share a view with your own department');
  }
  const def = querySchema.parse({ ...input.definition, dataset: input.dataset });
  const [v] = await db('reporting.saved_view').insert({ dataset: input.dataset, name: input.name, owner_id: ctx.user.id, visibility: input.visibility, department_id: dept, definition: JSON.stringify({ ...def, page: 1 }) }).returning('id');
  return v.id as string;
}

export async function deleteView(db: Db, ctx: Ctx, id: string) {
  const v = await db('reporting.saved_view').where({ id }).first();
  if (!v) throw notFound('View');
  if (v.owner_id !== ctx.user.id && !can(ctx.user, 'reporting.view.publish')) throw forbidden();
  await db('reporting.saved_view').where({ id }).del();
}

// ── exports: small ones stream back, big ones run as background jobs ──────
export async function requestExport(db: Db, ctx: Ctx, input: QueryInput, format: ExportFormat) {
  const ds = getDataset(input.dataset);
  if (!ds) throw notFound('Dataset');
  if (!can(ctx.user, 'reporting.dataset.export')) throw forbidden('You do not have permission to export');
  if (input.columns?.some((k) => ds.columns.find((c) => c.key === k)?.mask === 'pii') && !can(ctx.user, 'reporting.dataset.export_pii')) {
    // masked values export masked; allowed, but never unmasked without the PII permission
  }
  const probe = await runQuery(db, ctx, { ...input, page: 1, page_size: 1 });
  if (probe.total <= SYNC_ROW_LIMIT) {
    return { mode: 'sync' as const, file: await buildExport(db, ctx, input, format) };
  }
  const [job] = await db('reporting.export_job').insert({ user_id: ctx.user.id, dataset: input.dataset, query: JSON.stringify(input), format }).returning('id');
  await enqueue('reporting.export', { jobId: job.id });
  return { mode: 'async' as const, jobId: job.id as string, rows: probe.total };
}

const MIME: Record<ExportFormat, string> = { csv: 'text/csv; charset=utf-8', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pdf: 'application/pdf' };

/** Background worker: build the file, store it encrypted, notify the user. Link expires after 24 hours. */
export async function processExportJob(db: Db, jobId: string, ctxLoader: (userId: string) => Promise<Ctx>) {
  const job = await db('reporting.export_job').where({ id: jobId }).first();
  if (!job || job.status !== 'queued') return;
  await db('reporting.export_job').where({ id: jobId }).update({ status: 'running' });
  try {
    const ctx = await ctxLoader(job.user_id);
    const built = await db.transaction((trx) => buildExport(trx, ctx, job.query as QueryInput, job.format as ExportFormat, { background: true }));
    const fileId = await storeGenerated(db, job.user_id, built.filename, MIME[job.format as ExportFormat], built.data);
    const expires = new Date(Date.now() + 24 * 3600_000);
    await db('reporting.export_job').where({ id: jobId }).update({ status: 'done', file_id: fileId, row_count: built.rows, expires_at: expires, finished_at: db.fn.now() });
    await notify(db, { userIds: [job.user_id], eventType: 'export_ready', vars: { dataset: job.dataset, format: job.format, rows: built.rows, expires: eatStamp(expires) }, link: `/exports?job=${jobId}` });
  } catch (err) {
    await db('reporting.export_job').where({ id: jobId }).update({ status: 'failed', error: String((err as Error).message).slice(0, 500), finished_at: db.fn.now() });
    await notify(db, { userIds: [job.user_id], eventType: 'export_ready', vars: { dataset: job.dataset, format: job.format, rows: 0, expires: 'n/a' } });
  }
}

export async function getExportJob(db: Db, ctx: Ctx, id: string) {
  const j = await db('reporting.export_job').where({ id, user_id: ctx.user.id }).first();
  if (!j) throw notFound('Export');
  const expired = j.expires_at && new Date(j.expires_at).getTime() < Date.now();
  return { id: j.id, dataset: j.dataset, format: j.format, status: expired ? 'expired' : j.status, rows: j.row_count, expiresAt: j.expires_at, error: j.error, createdAt: j.created_at };
}

export async function exportJobFile(db: Db, ctx: Ctx, id: string) {
  const j = await db('reporting.export_job').where({ id, user_id: ctx.user.id }).first();
  if (!j) throw notFound('Export');
  if (j.status !== 'done' || !j.file_id) throw new AppError(409, 'This export is not ready', ErrorCode.INVALID_STATE);
  if (new Date(j.expires_at).getTime() < Date.now()) throw new AppError(410, 'This download link has expired. Run the export again.', 'EXPIRED');
  return j.file_id as string;
}

export const listMyExports = (db: Db, ctx: Ctx) =>
  db('reporting.export_job').where({ user_id: ctx.user.id }).orderBy('created_at', 'desc').limit(30).select('id', 'dataset', 'format', 'status', 'row_count', 'expires_at', 'created_at', 'error');

// ── dashboards: tiles are registered; each tile has its own permission ────
export interface DashboardTile {
  key: string;
  title: string;
  kind: 'number' | 'list' | 'bars';
  permission: string;
  /** Link the tile drills down to (every tile opens its rows). */
  link?: string;
  load(db: Db, ctx: Ctx): Promise<{ value?: number | string; items?: { label: string; value: number | string; link?: string }[]; hint?: string }>;
}
const tiles = new Map<string, DashboardTile>();
export const registerDashboardTile = (t: DashboardTile): void => void tiles.set(t.key, t);

export async function loadDashboard(db: Db, ctx: Ctx) {
  const out = [];
  for (const t of tiles.values()) {
    if (!can(ctx.user, t.permission)) continue;
    try { out.push({ key: t.key, title: t.title, kind: t.kind, link: t.link, ...(await t.load(db, ctx)) }); } catch { /* a broken tile never breaks the page */ }
  }
  return out;
}

export function registerPlatformTiles(): void {
  registerDashboardTile({
    key: 'my_approvals', title: 'Waiting for my approval', kind: 'number', permission: 'workflow.queue.view', link: '/approvals',
    load: async (db, ctx) => ({ value: Number((await db('workflow.pending_step as p').join('workflow.instance as i', 'i.id', 'p.instance_id').whereNull('p.completed_at').where('i.state', 'in_approval').whereRaw('? = ANY (p.eligible_user_ids)', [ctx.user.id]).count({ n: '*' }).first())?.n ?? 0) }),
  });
  registerDashboardTile({
    key: 'overdue_approvals', title: 'Overdue approvals (county)', kind: 'number', permission: 'audit.event.view_all', link: '/reports/approvals?preset=overdue',
    load: async (db) => ({ value: Number((await db('workflow.pending_step as p').join('workflow.instance as i', 'i.id', 'p.instance_id').whereNull('p.completed_at').where('i.state', 'in_approval').where('p.due_at', '<', db.fn.now()).count({ n: '*' }).first())?.n ?? 0) }),
  });
  registerDashboardTile({
    key: 'approvals_by_age', title: 'Pending approvals by age', kind: 'bars', permission: 'audit.event.view_all', link: '/reports/approvals',
    load: async (db) => {
      const r = await db.raw(`SELECT CASE WHEN age < 1 THEN '< 1 day' WHEN age < 3 THEN '1–3 days' WHEN age < 7 THEN '3–7 days' ELSE '> 7 days' END AS bucket, count(*)::int AS n
        FROM (SELECT extract(epoch FROM (now() - p.opened_at)) / 86400 AS age FROM workflow.pending_step p JOIN workflow.instance i ON i.id = p.instance_id WHERE p.completed_at IS NULL AND i.state = 'in_approval') x GROUP BY 1`);
      const order = ['< 1 day', '1–3 days', '3–7 days', '> 7 days'];
      const m = new Map<string, number>(r.rows.map((x: { bucket: string; n: number }) => [x.bucket, x.n]));
      return { items: order.map((b) => ({ label: b, value: m.get(b) ?? 0 })) };
    },
  });
  registerDashboardTile({
    key: 'exceptions', title: 'Approvals with no approver', kind: 'number', permission: 'workflow.exception.view', link: '/workflow/exceptions',
    load: async (db) => ({ value: Number((await db('workflow.instance').where({ state: 'exception' }).count({ n: '*' }).first())?.n ?? 0) }),
  });
  registerDashboardTile({
    key: 'pending_matrix', title: 'Permission changes awaiting review', kind: 'number', permission: 'iam.matrix.approve', link: '/admin/permissions',
    load: async (db) => ({ value: Number((await db('iam.matrix_changes').where({ status: 'pending' }).count({ n: '*' }).first())?.n ?? 0) }),
  });
  registerDashboardTile({
    key: 'failed_logins', title: 'Failed sign-ins (24 h)', kind: 'number', permission: 'audit.technical.view', link: '/admin/security',
    load: async (db) => ({ value: Number((await db('audit.audit_event').where({ action: 'failed_login' }).where('occurred_at', '>', db.raw(`now() - interval '24 hours'`)).count({ n: '*' }).first())?.n ?? 0) }),
  });
  registerDashboardTile({
    key: 'users_by_role', title: 'Active users by role', kind: 'bars', permission: 'iam.user.view', link: '/admin/users',
    load: async (db) => {
      const r = await db('iam.user_roles as r').join('iam.users as u', 'u.id', 'r.user_id').join('iam.roles as ro', 'ro.code', 'r.role_code').whereNull('r.revoked_at').where('u.status', 'active').groupBy('ro.name').select('ro.name').count({ n: '*' }).orderBy('n', 'desc');
      return { items: (r as unknown as { name: string; n: string }[]).map((x) => ({ label: x.name, value: Number(x.n) })) };
    },
  });
  registerDashboardTile({
    key: 'audit_integrity', title: 'Audit trail integrity', kind: 'number', permission: 'audit.event.view_all', link: '/admin/security',
    load: async (db) => {
      const { verifyChain } = await import('../audit/audit.service.js');
      const r = await verifyChain(db);
      return { value: r.ok ? 'Intact' : 'BROKEN', hint: `${r.checked} events checked` };
    },
  });
}

export const badReq = badRequest;
