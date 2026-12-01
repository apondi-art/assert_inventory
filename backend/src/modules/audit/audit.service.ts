import { newId } from '../../utils/conventions.js';
import { sha256, stableStringify } from '../../platform/crypto.js';
import type { Db } from '../../platform/db.js';
import type { Ctx, RequestMeta } from '../../platform/context.js';

export type AuditAction =
  | 'create' | 'update' | 'submit' | 'approve' | 'reject' | 'return' | 'post' | 'reverse'
  | 'export' | 'import' | 'login' | 'logout' | 'failed_login' | 'view_sensitive' | 'configure'
  | 'password_change' | 'mfa' | 'lock' | 'unlock' | 'revoke' | 'delegate' | 'upload' | 'download';

export interface AuditEventInput {
  action: AuditAction | string;
  objectType?: string;
  objectId?: string;
  documentNo?: string;
  departmentId?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string;
}

export interface AuditActor {
  userId?: string | null;
  actingForUserId?: string | null;
  roleUsed?: string | null;
  sessionId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

const STREAMS = 16;
export const streamOf = (key: string): number => parseInt(sha256(key).slice(0, 4), 16) % STREAMS;

export function actorFrom(ctx?: Ctx, meta?: RequestMeta): AuditActor {
  const grant = ctx?.user.grants.find((g) => g.actingFor);
  return {
    userId: ctx?.user.id ?? null,
    actingForUserId: grant?.actingFor ?? null,
    roleUsed: ctx?.user.roles[0] ?? null,
    sessionId: ctx?.sessionId || null, // background jobs act with no session
    ip: ctx?.ip || meta?.ip || null,
    userAgent: ctx?.userAgent ?? meta?.userAgent ?? null,
    requestId: ctx?.requestId ?? meta?.requestId ?? null,
  };
}

function eventHash(prev: string, e: Record<string, unknown>): string {
  return sha256(prev + stableStringify(e));
}

function hashBody(row: {
  occurred_at: Date | string; user_id: unknown; acting_for_user_id: unknown; action: unknown; object_type: unknown;
  object_id: unknown; document_no: unknown; before: unknown; after: unknown; reason: unknown;
}) {
  return {
    t: new Date(row.occurred_at).toISOString(),
    u: row.user_id ?? null,
    a: row.acting_for_user_id ?? null,
    act: row.action,
    ot: row.object_type ?? null,
    oi: row.object_id ?? null,
    dn: row.document_no ?? null,
    b: row.before ?? null,
    af: row.after ?? null,
    r: row.reason ?? null,
  };
}

/**
 * Append an audit event inside the caller's transaction. Events are hash-chained per
 * stream (16 streams so concurrent writers rarely queue on the same advisory lock) and
 * the table rejects UPDATE/DELETE, so tampering is detectable via verifyChain().
 */
export async function recordAudit(db: Db, actor: AuditActor, input: AuditEventInput): Promise<string> {
  const id = newId();
  const occurred = new Date();
  const stream = streamOf(input.objectType ?? input.action);
  await db.raw('SELECT pg_advisory_xact_lock(?, ?)', [7401, stream]);
  const prevRow = await db('audit.audit_event').where({ stream }).orderBy('seq', 'desc').first('hash');
  const prev: string = prevRow?.hash ?? 'GENESIS';
  const before = input.before === undefined ? null : JSON.parse(stableStringify(input.before));
  const after = input.after === undefined ? null : JSON.parse(stableStringify(input.after));
  const body = hashBody({
    occurred_at: occurred, user_id: actor.userId, acting_for_user_id: actor.actingForUserId, action: input.action,
    object_type: input.objectType, object_id: input.objectId, document_no: input.documentNo, before, after, reason: input.reason,
  });
  await db('audit.audit_event').insert({
    id,
    occurred_at: occurred,
    stream,
    user_id: actor.userId ?? null,
    acting_for_user_id: actor.actingForUserId ?? null,
    role_used: actor.roleUsed ?? null,
    ip: actor.ip ?? null,
    user_agent: actor.userAgent?.slice(0, 300) ?? null,
    session_id: actor.sessionId || null,
    action: input.action,
    object_type: input.objectType ?? null,
    object_id: input.objectId ?? null,
    document_no: input.documentNo ?? null,
    department_id: input.departmentId ?? null,
    before: before === null ? null : JSON.stringify(before),
    after: after === null ? null : JSON.stringify(after),
    reason: input.reason ?? null,
    request_id: actor.requestId ?? null,
    prev_hash: prev,
    hash: eventHash(prev, body),
  });
  return id;
}

export const audit = (db: Db, ctx: Ctx, input: AuditEventInput) => recordAudit(db, actorFrom(ctx), input);

/** Recompute every chain and report the first break per stream. */
export async function verifyChain(db: Db): Promise<{ ok: boolean; checked: number; breaks: { stream: number; seq: string }[] }> {
  const breaks: { stream: number; seq: string }[] = [];
  let checked = 0;
  for (let s = 0; s < STREAMS; s++) {
    let prev = 'GENESIS';
    const rows = await db('audit.audit_event').where({ stream: s }).orderBy('seq');
    for (const r of rows) {
      checked++;
      const expected = eventHash(prev, hashBody(r));
      if (r.prev_hash !== prev || r.hash !== expected) {
        breaks.push({ stream: s, seq: String(r.seq) });
        break;
      }
      prev = r.hash;
    }
  }
  return { ok: breaks.length === 0, checked, breaks };
}
