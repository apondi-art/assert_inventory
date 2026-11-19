import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { config } from './config.js';

/**
 * Object storage, provider-agnostic: any S3-compatible service (Tigris, R2, MinIO, AWS, County MinIO)
 * or the local disk. Files are encrypted by the application (AES-256-GCM, per-file key derived from
 * the master key) BEFORE they reach the store, so the provider only ever holds ciphertext.
 */
export interface BlobStore {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  del(key: string): Promise<void>;
  ping(): Promise<void>;
}

class LocalStore implements BlobStore {
  private root = path.resolve(config().STORAGE_LOCAL_DIR);
  private full(key: string) {
    const p = path.resolve(this.root, key);
    if (!p.startsWith(this.root + path.sep)) throw new Error('bad storage key');
    return p;
  }
  async put(key: string, data: Buffer) {
    const p = this.full(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, data, { mode: 0o600 });
  }
  get(key: string) {
    return fs.readFile(this.full(key));
  }
  async del(key: string) {
    await fs.rm(this.full(key), { force: true });
  }
  async ping() {
    await fs.mkdir(this.root, { recursive: true });
    await fs.access(this.root);
  }
}

class S3Store implements BlobStore {
  private c = new S3Client({
    region: config().S3_REGION,
    endpoint: config().S3_ENDPOINT,
    forcePathStyle: config().S3_FORCE_PATH_STYLE,
    credentials: config().S3_ACCESS_KEY ? { accessKeyId: config().S3_ACCESS_KEY!, secretAccessKey: config().S3_SECRET_KEY ?? '' } : undefined,
  });
  private bucket = config().S3_BUCKET;
  async put(key: string, data: Buffer, contentType: string) {
    await this.c.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: data, ContentType: contentType }));
  }
  async get(key: string) {
    const r = await this.c.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    return Buffer.from(await r.Body!.transformToByteArray());
  }
  async del(key: string) {
    await this.c.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
  async ping() {
    await this.c.send(new HeadBucketCommand({ Bucket: this.bucket }));
  }
}

let store: BlobStore | undefined;
export const blobStore = (): BlobStore => (store ??= config().STORAGE_DRIVER === 's3' ? new S3Store() : new LocalStore());
export function setBlobStoreForTests(s: BlobStore | undefined): void {
  store = s;
}

const masterKey = (): Buffer => crypto.scryptSync(config().FIELD_ENCRYPTION_KEY, 'iamrs-files-v1', 32);

export function encryptBlob(plain: Buffer, fileId: string): Buffer {
  const key = crypto.createHmac('sha256', masterKey()).update(fileId).digest();
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]);
}

export function decryptBlob(blob: Buffer, fileId: string): Buffer {
  const key = crypto.createHmac('sha256', masterKey()).update(fileId).digest();
  const d = crypto.createDecipheriv('aes-256-gcm', key, blob.subarray(0, 12));
  d.setAuthTag(blob.subarray(12, 28));
  return Buffer.concat([d.update(blob.subarray(28)), d.final()]);
}
