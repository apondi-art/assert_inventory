import JSZip from 'jszip';
import type { Db } from '../../platform/db.js';
import type { Ctx } from '../../platform/context.js';
import { badRequest, forbidden, notFound } from '../../platform/errors.js';
import { can } from '../iam/permissions.js';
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

  // Run the query
  const queryInput: QueryInput = { dataset: datasetKey, page: 1, page_size: 50, filters: [] };
  const result = await runQuery(db, ctx, queryInput, { noPaging: true, maxRows: 50000 });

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
    filtersText: [],
    asAt: stamp,
    generatedAt: new Date(),
  };
  const data = await buildXlsx(result, meta);
  return { filename, mime, data };
}

// ── Quarterly Pack ────────────────────────────────────────────────────────────

export async function listPacks(db: Db, ctx: Ctx): Promise<PackRow[]> {
  if (!can(ctx.user, 'reporting.treasury.create')) throw forbidden('You do not have permission to view treasury packs');
  return db('reporting.treasury_pack')
    .select('id', 'pack_no', 'period_label', 'financial_year', 'scope', 'status', 'register_count', 'generated_at', 'generated_by')
    .orderBy('generated_at', 'desc')
    .limit(50) as unknown as Promise<PackRow[]>;
}

export async function createPack(
  db: Db,
  ctx: Ctx,
  input: { periodLabel: string; financialYear: string; scope?: 'county' | 'department'; departmentId?: string | null },
): Promise<{ id: string; packNo: string }> {
  if (!can(ctx.user, 'reporting.treasury.create')) throw forbidden('You do not have permission to generate treasury packs');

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

    // Collect all datasets the user can see
    const datasets = listDatasets().filter((d) => can(ctx.user, d.viewPermission));

    const zip = new JSZip();

    for (const d of datasets) {
      try {
        const queryInput: QueryInput = { dataset: d.key, page: 1, page_size: 50, filters: [] };
        const result = await runQuery(db, ctx, queryInput, { noPaging: true, maxRows: 50000 });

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
      } catch {
        // If a single register fails, include an error note but continue
        zip.file(`registers/${d.key}/ERROR.txt`, `Failed to generate register: ${d.key}\n`);
      }
    }

    // Add certification page
    const certContent = [
      `QUARTERLY TREASURY PACK CERTIFICATION`,
      ``,
      `Pack Number:    ${pack.pack_no as string}`,
      `Period:         ${pack.period_label as string}`,
      `Financial Year: ${pack.financial_year as string}`,
      `Scope:          ${pack.scope as string}`,
      `Generated by:   ${ctx.user.fullName}`,
      `Generated at:   ${new Date().toLocaleString('en-KE', { timeZone: 'Africa/Nairobi' })}`,
      `Registers:      ${datasets.length}`,
      ``,
      `This pack was generated by the Kisumu County IAMRS.`,
      `Confidential — County Government of Kisumu`,
    ].join('\n');
    zip.file('CERTIFICATION.txt', certContent);

    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });

    const fileId = await storeGenerated(db, pack.generated_by as string, `treasury-pack-${pack.pack_no as string}.zip`, 'application/zip', zipBuffer);

    await db('reporting.treasury_pack').where({ id: packId }).update({
      status: 'ready',
      file_id: fileId,
      register_count: datasets.length,
    });

    await notify(db, {
      userIds: [pack.generated_by as string],
      eventType: 'export_ready',
      vars: { dataset: 'Treasury Pack', format: 'zip', rows: datasets.length, expires: 'never' },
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
