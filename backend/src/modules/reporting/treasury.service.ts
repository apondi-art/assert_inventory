import JSZip from 'jszip';
import type { Db } from '../../platform/db.js';
import type { Ctx } from '../../platform/context.js';
import { badRequest, forbidden, notFound } from '../../platform/errors.js';
import { can, scopeFor } from '../iam/permissions.js';
import { storeGenerated } from '../files/files.service.js';
import { notify } from '../notifications/notifications.service.js';
import { enqueue } from '../../platform/jobs.js';
import { blobStore, decryptBlob } from '../../platform/storage.js';
import { listDatasets, getDataset } from './datasets.js';
import { runQuery, QueryInput } from './query.js';
import { buildXlsx, buildPdf, fillTreasuryTemplate, ExportMeta } from './exports.js';
import { nextNumber } from '../core/core.service.js';

// ── Types ────────────────────────────────────────────────────────────────────

export interface TemplateRow {
  register_code: string;
  sheet_title: string;
  layout: Record<string, unknown>;
  updated_at: Date;
  has_file: boolean;
}

export interface PackRow {
  id: string;
  pack_no: string;
  period_label: string;
  financial_year: string;
  scope: string;
  status: string;
  register_count: number | null;
  generated_at: Date;
  generated_by: string;
}

// ── Treasury Template Management ─────────────────────────────────────────────

export async function listTemplates(db: Db): Promise<TemplateRow[]> {
  const rows = await db('reporting.treasury_template')
    .select('register_code', 'sheet_title', 'layout', 'updated_at', db.raw('(file_id IS NOT NULL) as has_file'))
    .orderBy('register_code');
  return rows as unknown as TemplateRow[];
}

export async function saveTemplateLayout(
  db: Db,
  ctx: Ctx,
  registerCode: string,
  layout: { firstDataRow: number; columns: string[]; sheetName?: string },
): Promise<void> {
  if (!can(ctx.user, 'reporting.treasury.create')) throw forbidden('You do not have permission to manage treasury templates');
  await db('reporting.treasury_template')
    .insert({
      register_code: registerCode,
      sheet_title: registerCode,
      layout: JSON.stringify(layout),
      updated_at: db.fn.now(),
    })
    .onConflict('register_code')
    .merge({ layout: JSON.stringify(layout), updated_at: db.fn.now() });
}

export async function uploadTemplateFile(
  db: Db,
  ctx: Ctx,
  registerCode: string,
  filename: string,
  data: Buffer,
): Promise<void> {
  if (!can(ctx.user, 'reporting.treasury.create')) throw forbidden('You do not have permission to manage treasury templates');
  const fileId = await storeGenerated(db, ctx.user.id, filename, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', data);
  await db('reporting.treasury_template')
    .insert({
      register_code: registerCode,
      sheet_title: registerCode,
      layout: JSON.stringify({}),
      file_id: fileId,
      updated_at: db.fn.now(),
    })
    .onConflict('register_code')
    .merge({ file_id: fileId, updated_at: db.fn.now() });
}

// ── Department narrowing ─────────────────────────────────────────────────────

/** Throw unless the caller's treasury export scope covers this department. */
function assertDepartmentAccess(ctx: Ctx, departmentId: string, permission: string): void {
  const s = scopeFor(ctx.user, permission);
  if (!s.countyWide && !s.departmentIds.includes(departmentId)) {
    throw forbidden('You do not have access to this department');
  }
}

/**
 * A copy of ctx whose grants only reach one department: county grants become
 * that department, department grants keep only it. Every dataset's scope rule
 * then yields that department's rows alone.
 */
export function narrowToDepartment(ctx: Ctx, departmentId: string): Ctx {
  const narrow = <G extends { scopeType: string; scopeIds: string[] }>(g: G): G =>
    g.scopeType === 'county' ? { ...g, scopeType: 'department', scopeIds: [departmentId] }
      : g.scopeType === 'department' ? { ...g, scopeIds: g.scopeIds.filter((id) => id === departmentId) }
        : g;
  return { ...ctx, user: { ...ctx.user, grants: ctx.user.grants.map(narrow), extraGrants: ctx.user.extraGrants.map(narrow) } };
}

export async function generateTreasuryExport(
  db: Db,
  ctx: Ctx,
  registerCode: string,
  opts: { departmentId?: string } = {},
): Promise<{ filename: string; mime: string; data: Buffer }> {
  if (!can(ctx.user, 'reporting.treasury.export')) throw forbidden('You do not have permission to export treasury formats');

  // Find matching dataset (case-insensitive match against dataset keys)
  const datasetKey = registerCode.toLowerCase();
  const ds = getDataset(datasetKey);
  if (!ds) throw notFound('Dataset for register ' + registerCode);

  let queryCtx = ctx;
  let deptName: string | null = null;
  if (opts.departmentId) {
    assertDepartmentAccess(ctx, opts.departmentId, 'reporting.treasury.export');
    const dept = await db('core.org_unit').where({ id: opts.departmentId }).first('name');
    if (!dept) throw notFound('Department');
    deptName = dept.name as string;
    queryCtx = narrowToDepartment(ctx, opts.departmentId);
  }

  // Run the query
  const queryInput: QueryInput = { dataset: datasetKey, page: 1, page_size: 50, filters: [] };
  const result = await runQuery(db, queryCtx, queryInput, { noPaging: true, maxRows: 50000 });

  // Get the template if configured
  const template = await db('reporting.treasury_template').where({ register_code: registerCode }).first();

  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `treasury-${datasetKey}-${stamp}.xlsx`;
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  // If template has a file_id: use fillTreasuryTemplate; otherwise fall back to buildXlsx
  if (template?.file_id) {
    const fileRow = await db('platform.file').where({ id: template.file_id }).first();
    if (fileRow) {
      const blob = await blobStore().get(fileRow.storage_key as string);
      const templateBuffer = decryptBlob(blob, fileRow.id as string);
      const layout = (template.layout ?? {}) as { firstDataRow?: number; columns?: string[]; sheetName?: string };
      const data = await fillTreasuryTemplate(templateBuffer, {
        sheet: layout.sheetName,
        firstDataRow: layout.firstDataRow ?? 2,
        columns: layout.columns ?? result.columns.map((c) => c.key),
        rows: result.rows as Record<string, unknown>[],
        signers: { prepared: ctx.user.fullName },
      });
      return { filename, mime, data };
    }
  }

  // Fallback: plain xlsx
  const meta: ExportMeta = {
    title: ds.label,
    reference: `TREASURY/${registerCode}`,
    userName: ctx.user.fullName,
    filtersText: deptName ? [`Department: ${deptName}`] : [],
    asAt: stamp,
    generatedAt: new Date(),
  };
  const data = await buildXlsx(result, meta);
  return { filename, mime, data };
}

// ── Quarterly Pack ────────────────────────────────────────────────────────────

export async function listPacks(db: Db, ctx: Ctx): Promise<PackRow[]> {
  if (!can(ctx.user, 'reporting.treasury.create') && !can(ctx.user, 'reporting.treasury.export')) {
    throw forbidden('You do not have permission to view treasury packs');
  }

  const q = db('reporting.treasury_pack')
    .select('id', 'pack_no', 'period_label', 'financial_year', 'scope', 'status', 'register_count', 'generated_at', 'generated_by')
    .orderBy('generated_at', 'desc')
    .limit(50);

  // Department-scoped users (e.g. HAMU) only see packs for their own department(s)
  const sc = scopeFor(ctx.user, 'reporting.treasury.create');
  const se = scopeFor(ctx.user, 'reporting.treasury.export');
  const isCountyWide = sc.countyWide || se.countyWide;
  if (!isCountyWide) {
    const deptIds = [...new Set([...sc.departmentIds, ...se.departmentIds])];
    if (deptIds.length) q.whereIn('department_id', deptIds);
    else q.whereRaw('false');
  }

  return q as unknown as Promise<PackRow[]>;
}

export async function createPack(
  db: Db,
  ctx: Ctx,
  input: { periodLabel: string; financialYear: string; scope?: 'county' | 'department'; departmentId?: string | null },
): Promise<{ id: string; packNo: string }> {
  if (!can(ctx.user, 'reporting.treasury.create')) throw forbidden('You do not have permission to generate treasury packs');
  if (input.scope === 'department') {
    if (!input.departmentId) throw badRequest('Choose a department for a department pack');
    assertDepartmentAccess(ctx, input.departmentId, 'reporting.treasury.create');
  }

  const fyYear = input.financialYear.replace('/', '-');
  const packNo = await nextNumber(db, 'TPACK', { YEAR: fyYear });

  const [row] = await db('reporting.treasury_pack').insert({
    pack_no: packNo,
    period_label: input.periodLabel,
    financial_year: input.financialYear,
    scope: input.scope ?? 'county',
    department_id: input.departmentId ?? null,
    status: 'pending',
    generated_by: ctx.user.id,
    generated_at: db.fn.now(),
  }).returning('id');

  await enqueue('reporting.treasury_pack', { packId: row.id });

  return { id: row.id as string, packNo };
}

export async function processPack(
  db: Db,
  packId: string,
  ctxLoader: (userId: string) => Promise<Ctx>,
): Promise<void> {
  const pack = await db('reporting.treasury_pack').where({ id: packId }).first();
  if (!pack || pack.status !== 'pending') return;

  await db('reporting.treasury_pack').where({ id: packId }).update({ status: 'generating' });

  try {
    const ctx = await ctxLoader(pack.generated_by as string);

    // A department pack holds only that department's rows.
    const packCtx = pack.scope === 'department' && pack.department_id
      ? narrowToDepartment(ctx, pack.department_id as string)
      : ctx;

    // Collect all datasets the user can see
    // The audit trail and approvals queue are internal records, not Treasury registers.
    const NOT_FOR_TREASURY = new Set(['audit', 'approvals']);
    const datasets = listDatasets().filter((d) => !NOT_FOR_TREASURY.has(d.key) && can(packCtx.user, d.viewPermission));

    const zip = new JSZip();
    const failures: string[] = [];
    let successCount = 0;

    for (const d of datasets) {
      try {
        const queryInput: QueryInput = { dataset: d.key, page: 1, page_size: 50, filters: [] };
        const result = await runQuery(db, packCtx, queryInput, { noPaging: true, maxRows: 50000 });

        const meta: ExportMeta = {
          title: d.label,
          reference: `${pack.pack_no as string}/${d.key}`,
          userName: ctx.user.fullName,
          filtersText: [`Pack: ${pack.period_label as string}`],
          asAt: new Date().toISOString().slice(0, 10),
          generatedAt: new Date(),
        };

        const xlsxBuffer = await buildXlsx(result, meta);
        const pdfBuffer = await buildPdf(result, meta);

        zip.file(`registers/${d.key}/${d.key}.xlsx`, xlsxBuffer);
        zip.file(`registers/${d.key}/${d.key}.pdf`, pdfBuffer);
        successCount++;
      } catch (err) {
        const msg = String((err as Error).message ?? err);
        failures.push(`${d.key}: ${msg}`);
        zip.file(`registers/${d.key}/ERROR.txt`, `Failed to generate register: ${d.key}\n${msg}\n`);
      }
    }

    // Add certification page (includes failure list if any)
    const certLines = [
      `QUARTERLY TREASURY PACK CERTIFICATION`,
      ``,
      `Pack Number:    ${pack.pack_no as string}`,
      `Period:         ${pack.period_label as string}`,
      `Financial Year: ${pack.financial_year as string}`,
      `Scope:          ${pack.scope as string}`,
      `Generated by:   ${ctx.user.fullName}`,
      `Generated at:   ${new Date().toLocaleString('en-KE', { timeZone: 'Africa/Nairobi' })}`,
      `Registers OK:   ${successCount}`,
      `Registers failed: ${failures.length}`,
    ];
    if (failures.length) {
      certLines.push(``, `FAILURES:`);
      certLines.push(...failures.map((f) => `  - ${f}`));
    }
    certLines.push(``, `This pack was generated by the Kisumu County IAMRS.`, `Confidential — County Government of Kisumu`);
    zip.file('CERTIFICATION.txt', certLines.join('\n'));

    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });

    const fileId = await storeGenerated(db, pack.generated_by as string, `treasury-pack-${pack.pack_no as string}.zip`, 'application/zip', zipBuffer);

    await db('reporting.treasury_pack').where({ id: packId }).update({
      status: 'ready',
      file_id: fileId,
      register_count: successCount,
    });

    await notify(db, {
      userIds: [pack.generated_by as string],
      eventType: 'export_ready',
      vars: { dataset: 'Treasury Pack', format: 'zip', rows: successCount, expires: 'never' },
      link: '/reports/treasury-pack',
    });
  } catch (err) {
    await db('reporting.treasury_pack').where({ id: packId }).update({
      status: 'failed',
      error: String((err as Error).message ?? err).slice(0, 500),
    });
  }
}

export async function downloadPack(
  db: Db,
  ctx: Ctx,
  packId: string,
): Promise<{ filename: string; data: Buffer; mime: string }> {
  if (!can(ctx.user, 'reporting.treasury.export')) throw forbidden('You do not have permission to download treasury packs');

  const pack = await db('reporting.treasury_pack').where({ id: packId }).first();
  if (!pack) throw notFound('Treasury pack');
  if (pack.status !== 'ready' || !pack.file_id) throw badRequest('This treasury pack is not ready for download');

  // Dept-scoped users may only download packs for their own department
  const se = scopeFor(ctx.user, 'reporting.treasury.export');
  if (!se.countyWide) {
    if (!pack.department_id || !se.departmentIds.includes(pack.department_id as string)) {
      throw forbidden('You do not have access to this treasury pack');
    }
  }

  const fileRow = await db('platform.file').where({ id: pack.file_id }).first();
  if (!fileRow) throw notFound('Pack file');

  const blob = await blobStore().get(fileRow.storage_key as string);
  const data = decryptBlob(blob, fileRow.id as string);

  return {
    filename: `treasury-pack-${pack.pack_no as string}.zip`,
    mime: 'application/zip',
    data,
  };
}
