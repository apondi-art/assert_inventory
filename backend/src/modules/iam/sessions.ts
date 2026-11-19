import type { Db } from '../../platform/db.js';
import { config } from '../../platform/config.js';
import { randomToken, sha256 } from '../../platform/crypto.js';
import type { RequestMeta } from '../../platform/context.js';

export const SESSION_COOKIE = 'iamrs_session';
const STEP_UP_MINUTES = 5;

export interface SessionRow {
  id: string;
  user_id: string;
  mfa_verified: boolean;
  step_up_until: Date | null;
}

export async function createSession(
  db: Db,
  userId: string,
  meta: RequestMeta,
  opts: { mfaVerified: boolean },
): Promise<{ token: string; id: string; expiresAt: Date }> {
  const c = config();
  if (c.SINGLE_SESSION) {
    await db('iam.sessions')
      .where({ user_id: userId })
      .whereNull('revoked_at')
      .update({ revoked_at: db.fn.now(), revoked_reason: 'replaced by new login' });
  }
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + c.SESSION_ABSOLUTE_HOURS * 3600_000);
  const [row] = await db('iam.sessions')
    .insert({
      user_id: userId,
      token_hash: sha256(token),
      expires_at: expiresAt,
      ip: meta.ip,
      user_agent: meta.userAgent.slice(0, 300),
      device_id: meta.deviceId ?? null,
      mfa_verified: opts.mfaVerified,
      mfa_verified_at: opts.mfaVerified ? db.fn.now() : null,
    })
    .returning('id');
  return { token, id: row.id, expiresAt };
}

/** Valid = not revoked, within absolute lifetime and idle window. Touches last_seen_at. */
export async function findValidSession(db: Db, token: string): Promise<SessionRow | null> {
  const s = await db('iam.sessions').where({ token_hash: sha256(token) }).whereNull('revoked_at').first();
  if (!s) return null;
  const now = Date.now();
  const idleMs = config().SESSION_IDLE_MINUTES * 60_000;
  if (new Date(s.expires_at).getTime() <= now || new Date(s.last_seen_at).getTime() + idleMs <= now) {
    await db('iam.sessions').where({ id: s.id }).update({ revoked_at: db.fn.now(), revoked_reason: 'expired' });
    return null;
  }
  if (now - new Date(s.last_seen_at).getTime() > 20_000) {
    await db('iam.sessions').where({ id: s.id }).update({ last_seen_at: db.fn.now() });
  }
  return s;
}

export const revokeSession = (db: Db, id: string, reason: string) =>
  db('iam.sessions').where({ id }).whereNull('revoked_at').update({ revoked_at: db.fn.now(), revoked_reason: reason });

export const revokeUserSessions = (db: Db, userId: string, reason: string, exceptId?: string) =>
  db('iam.sessions')
    .where({ user_id: userId })
    .whereNull('revoked_at')
    .modify((q) => exceptId && q.whereNot({ id: exceptId }))
    .update({ revoked_at: db.fn.now(), revoked_reason: reason });

export const markMfaVerified = (db: Db, id: string) =>
  db('iam.sessions').where({ id }).update({
    mfa_verified: true,
    mfa_verified_at: db.fn.now(),
    step_up_until: new Date(Date.now() + STEP_UP_MINUTES * 60_000),
  });

export const grantStepUp = (db: Db, id: string) =>
  db('iam.sessions').where({ id }).update({ step_up_until: new Date(Date.now() + STEP_UP_MINUTES * 60_000) });

export const stepUpActive = (s: SessionRow): boolean => !!s.step_up_until && new Date(s.step_up_until).getTime() > Date.now();
