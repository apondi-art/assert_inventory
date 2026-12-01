import crypto from 'node:crypto';
import net from 'node:net';
import { fileTypeFromBuffer } from 'file-type';
import type { Db } from '../../platform/db.js';
import { config } from '../../platform/config.js';
import { sha256 } from '../../platform/crypto.js';
import { AppError, ErrorCode, badRequest, forbidden, notFound } from '../../platform/errors.js';
import { blobStore, decryptBlob, encryptBlob } from '../../platform/storage.js';
import type { Ctx } from '../../platform/context.js';
import { audit } from '../audit/audit.service.js';
import { can } from '../iam/permissions.js';

/** PDF, JPG, PNG, XLSX, DOCX only (guide §14). Checked by magic bytes, never by extension or the client's MIME claim. */
const ALLOWED = new Map<string, string>([
  ['application/pdf', 'pdf'], ['image/jpeg', 'jpg'], ['image/png', 'png'],
  ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'xlsx'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx'],
]);

/** Optional ClamAV scan over the clamd TCP protocol (CLAMAV_HOST / CLAMAV_PORT). Without it the file is marked `skipped`. */
async function clamScan(buf: Buffer): Promise<'clean' | 'infected' | 'skipped'> {
  const host = process.env.CLAMAV_HOST;
  if (!host) return 'skipped';
  return new Promise((resolve, reject) => {
    const sock = net.connect({ host, port: Number(process.env.CLAMAV_PORT ?? 3310) }, () => {
      sock.write('zINSTREAM\0');
      for (let i = 0; i < buf.length; i += 64 * 1024) {
        const chunk = buf.subarray(i, i + 64 * 1024);
        const len = Buffer.alloc(4);
        len.writeUInt32BE(chunk.length);
        sock.write(len);
        sock.write(chunk);
      }
      sock.write(Buffer.alloc(4));
    });
    let out = '';
    sock.on('data', (d) => (out += d.toString()));
    sock.on('end', () => resolve(out.includes('FOUND') ? 'infected' : out.includes('OK') ? 'clean' : 'skipped'));
    sock.on('error', reject);
    sock.setTimeout(30_000, () => { sock.destroy(); reject(new Error('clamav timeout')); });
  });
}

export async function uploadFile(db: Db, ctx: Ctx, file: { buffer: Buffer; originalname: string }) {
  const max = config().MAX_UPLOAD_MB * 1024 * 1024;
  if (file.buffer.length === 0) throw badRequest('The file is empty');
  if (file.buffer.length > max) throw new AppError(413, `Files can be at most ${config().MAX_UPLOAD_MB} MB`, 'PAYLOAD_TOO_LARGE');
  const ft = await fileTypeFromBuffer(file.buffer);
  if (!ft || !ALLOWED.has(ft.mime)) throw new AppError(415, 'Only PDF, JPG, PNG, XLSX and DOCX files are accepted', ErrorCode.VALIDATION_ERROR);
  const scan = await clamScan(file.buffer).catch(() => 'skipped' as const);
  if (scan === 'infected') throw new AppError(422, 'The file failed the virus scan and was rejected', ErrorCode.VALIDATION_ERROR);
  const id = crypto.randomUUID();
  const key = `files/${id.slice(0, 2)}/${crypto.randomBytes(16).toString('hex')}`; // random name, never the user's
  await blobStore().put(key, encryptBlob(file.buffer, id), 'application/octet-stream');
  const safeName = file.originalname.replace(/[^\w.\- ]+/g, '_').slice(0, 150);
  await db('platform.file').insert({ id, storage_key: key, original_name: safeName, mime: ft.mime, size_bytes: file.buffer.length, sha256: sha256(file.buffer), virus_status: scan, uploaded_by: ctx.user.id });
  await audit(db, ctx, { action: 'upload', objectType: 'file', objectId: id, after: { name: safeName, mime: ft.mime, size: file.buffer.length } });
  return { id, name: safeName, mime: ft.mime, size: file.buffer.length, sha256: sha256(file.buffer) };
}

/** Owner modules say who may see or attach files for their records. Unregistered owner types are county-level only. */
export interface AttachmentOwner {
  canView(ctx: Ctx, ownerId: string): Promise<boolean> | boolean;
  canAttach(ctx: Ctx, ownerId: string): Promise<boolean> | boolean;
}
const owners = new Map<string, AttachmentOwner>();
export const registerAttachmentOwner = (type: string, o: AttachmentOwner): void => void owners.set(type, o);

/** Approval document code → the attachment owner type its supporting documents are filed under. */
const documentOwners = new Map<string, string>();
export const registerDocumentAttachments = (docCode: string, ownerType: string): void => void documentOwners.set(docCode, ownerType);
export const attachmentOwnerOf = (docCode: string): string | null => documentOwners.get(docCode) ?? null;
const countyAdmin = (ctx: Ctx) => can(ctx.user, 'audit.event.view_all');

async function mayView(ctx: Ctx, ownerType: string, ownerId: string) {
  const o = owners.get(ownerType);
  return o ? await o.canView(ctx, ownerId) : countyAdmin(ctx);
}

export async function attach(db: Db, ctx: Ctx, input: { ownerType: string; ownerId: string; docType: string; fileId: string; docNumber?: string; issuedOn?: string; expiresOn?: string }) {
  const o = owners.get(input.ownerType);
  const ok = o ? await o.canAttach(ctx, input.ownerId) : countyAdmin(ctx);
  if (!ok) throw forbidden('You cannot attach files to this record');
  const file = await db('platform.file').where({ id: input.fileId }).first();
  if (!file) throw notFound('File');
  if (file.uploaded_by !== ctx.user.id) throw forbidden('You can only attach files you uploaded');
  const prev = await db('platform.attachment').where({ owner_type: input.ownerType, owner_id: input.ownerId, doc_type: input.docType }).whereNull('voided_at').orderBy('version', 'desc').first();
  const [a] = await db('platform.attachment').insert({
    owner_type: input.ownerType, owner_id: input.ownerId, doc_type: input.docType, doc_number: input.docNumber ?? null, issued_on: input.issuedOn ?? null,
    expires_on: input.expiresOn ?? null, file_id: input.fileId, version: (prev?.version ?? 0) + 1, supersedes_id: prev?.id ?? null, uploaded_by: ctx.user.id,
  }).returning('*');
  await audit(db, ctx, { action: 'create', objectType: 'attachment', objectId: a.id, after: { ownerType: input.ownerType, ownerId: input.ownerId, docType: input.docType, version: a.version } });
  return a;
}

export async function listAttachments(db: Db, ctx: Ctx, ownerType: string, ownerId: string) {
  if (!(await mayView(ctx, ownerType, ownerId))) throw forbidden();
  return db('platform.attachment as a').join('platform.file as f', 'f.id', 'a.file_id').leftJoin('iam.users as u', 'u.id', 'a.uploaded_by')
    .where({ 'a.owner_type': ownerType, 'a.owner_id': ownerId }).select('a.*', 'f.original_name', 'f.mime', 'f.size_bytes', 'f.sha256', 'u.full_name as uploaded_by_name').orderBy([{ column: 'a.doc_type' }, { column: 'a.version', order: 'desc' }]);
}

/** Nothing is deleted: a void keeps the record and the file, with who and why. */
export async function voidAttachment(db: Db, ctx: Ctx, id: string, reason: string) {
  const a = await db('platform.attachment').where({ id }).first();
  if (!a) throw notFound('Attachment');
  const o = owners.get(a.owner_type);
  if (!(o ? await o.canAttach(ctx, a.owner_id) : countyAdmin(ctx))) throw forbidden();
  await db('platform.attachment').where({ id }).update({ voided_at: db.fn.now(), void_reason: reason });
  await audit(db, ctx, { action: 'update', objectType: 'attachment', objectId: id, reason: `voided: ${reason}` });
}

export async function downloadFile(db: Db, ctx: Ctx, fileId: string) {
  const f = await db('platform.file').where({ id: fileId }).first();
  if (!f || String(f.storage_key).startsWith(GATED)) throw notFound('File');
  let allowed = f.uploaded_by === ctx.user.id;
  if (!allowed) {
    const links = await db('platform.attachment').where({ file_id: fileId });
    for (const l of links) if (await mayView(ctx, l.owner_type, l.owner_id)) { allowed = true; break; }
  }
  if (!allowed && !countyAdmin(ctx)) throw notFound('File');
  const blob = await blobStore().get(f.storage_key);
  await audit(db, ctx, { action: 'download', objectType: 'file', objectId: fileId });
  return { name: f.original_name as string, mime: f.mime as string, data: decryptBlob(blob, f.id) };
}

/** Storage prefix of files that only their owning module may hand out, after its own checks. */
const GATED = 'gated/';

/**
 * Used by background jobs (exports) that generate files server-side. A `gated` file is refused by
 * `downloadFile`, even to its owner: e.g. an export that has not been approved.
 */
export async function storeGenerated(db: Db, userId: string, name: string, mime: string, data: Buffer, opts: { gated?: boolean } = {}): Promise<string> {
  const id = crypto.randomUUID();
  const key = `${opts.gated ? GATED : 'generated/'}${id.slice(0, 2)}/${crypto.randomBytes(16).toString('hex')}`;
  await blobStore().put(key, encryptBlob(data, id), 'application/octet-stream');
  await db('platform.file').insert({ id, storage_key: key, original_name: name, mime, size_bytes: data.length, sha256: sha256(data), virus_status: 'skipped', uploaded_by: userId });
  return id;
}
