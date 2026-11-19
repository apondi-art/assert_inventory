import { createHash } from 'node:crypto';
import type { Db } from '../../platform/db.js';
import { config } from '../../platform/config.js';
import { hmacSha256, randomToken, sha256, timingSafeEqualStr } from '../../platform/crypto.js';
import { AppError, ErrorCode, badRequest } from '../../platform/errors.js';
import type { Ctx, RequestMeta } from '../../platform/context.js';
import { recordAudit } from '../audit/audit.service.js';
import { queueEmail, usersWithRoles, notify } from '../notifications/notifications.service.js';
import { SYSTEM_EMAILS } from '../notifications/events.js';
import { hashPassword, passwordProblems, verifyPassword, wasRecentlyUsed } from './passwords.js';
import { createSession, grantStepUp, markMfaVerified, revokeSession, revokeUserSessions } from './sessions.js';
import { beginEnrolment, confirmEnrolment, verifyMfaCode } from './mfa.js';

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const DUMMY_HASH = '$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4Zm9vYmFyYmE';

// ── CAPTCHA after 3 failed attempts: self-hosted arithmetic challenge (works offline) ──
export function makeCaptcha(): { question: string; token: string } {
  const a = 2 + Math.floor(Math.random() * 9);
  const b = 2 + Math.floor(Math.random() * 9);
  const exp = Date.now() + 5 * 60_000;
  return { question: `${a} + ${b} = ?`, token: `${exp}.${hmacSha256(config().SESSION_SECRET, `${a + b}:${exp}`)}` };
}
export function checkCaptcha(token: string | undefined, answer: string | undefined): boolean {
  if (!token || !answer) return false;
  const [exp, sig] = token.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return timingSafeEqualStr(sig, hmacSha256(config().SESSION_SECRET, `${Number(answer)}:${exp}`));
}

// failures per email (known or not) so the CAPTCHA prompt does not reveal which accounts exist
const failures = new Map<string, { n: number; at: number }>();
const emailKey = (e: string) => createHash('sha256').update(e.toLowerCase()).digest('hex').slice(0, 16);
function failureCount(email: string): number {
  const f = failures.get(emailKey(email));
  if (!f || Date.now() - f.at > 15 * 60_000) return 0;
  return f.n;
}
const noteFailure = (email: string) => {
  const k = emailKey(email);
  failures.set(k, { n: failureCount(email) + 1, at: Date.now() });
};
export const resetFailureCounters = () => failures.clear();

const invalid = () => new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');

export interface LoginInput {
  email: string;
  password: string;
  captchaToken?: string;
  captchaAnswer?: string;
}

export interface LoginResult {
  token: string;
  expiresAt: Date;
  userId: string;
  pending?: 'mfa' | 'mfa_enrol' | 'password';
}

export async function login(db: Db, input: LoginInput, meta: RequestMeta): Promise<LoginResult> {
  const email = input.email.trim().toLowerCase();
  const actor = { ip: meta.ip, userAgent: meta.userAgent, requestId: meta.requestId };

  if (failureCount(email) >= 3 && !checkCaptcha(input.captchaToken, input.captchaAnswer)) {
    throw new AppError(401, 'Solve the check to continue', 'CAPTCHA_REQUIRED', undefined, { challenge: makeCaptcha() });
  }

  const u = await db('iam.users').where({ email }).first();
  if (!u || !u.password_hash || u.status === 'deactivated' || u.status === 'pending') {
    await verifyPassword(DUMMY_HASH, input.password); // equalise timing
    noteFailure(email);
    await recordAudit(db, actor, { action: 'failed_login', objectType: 'user', objectId: u?.id, reason: u ? `status ${u.status}` : 'unknown email', after: { email } });
    throw invalid();
  }

  if (u.locked_until && new Date(u.locked_until).getTime() > Date.now()) {
    const mins = Math.ceil((new Date(u.locked_until).getTime() - Date.now()) / 60_000);
    throw new AppError(423, `Account temporarily locked. Try again in ${mins} minute(s).`, ErrorCode.ACCOUNT_LOCKED);
  }

  const ok = await verifyPassword(u.password_hash, input.password);
  if (!ok) {
    noteFailure(email);
    const attempts = u.failed_attempts + 1;
    const lock = attempts >= MAX_ATTEMPTS;
    await db('iam.users').where({ id: u.id }).update({
      failed_attempts: lock ? 0 : attempts,
      locked_until: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
      status: 'active',
    });
    await recordAudit(db, { ...actor, userId: u.id }, { action: 'failed_login', objectType: 'user', objectId: u.id, reason: `attempt ${attempts}` });
    if (lock) {
      await recordAudit(db, { ...actor, userId: u.id }, { action: 'lock', objectType: 'user', objectId: u.id, reason: `${MAX_ATTEMPTS} failed attempts` });
      const admins = await usersWithRoles(db, ['HAMU', 'ICT', 'IA']);
      await notify(db, { userIds: admins, eventType: 'security_alert', vars: { what: 'Account locked', detail: `${u.email} was locked after ${MAX_ATTEMPTS} failed sign-ins from ${meta.ip}.` } });
      throw new AppError(423, `Account locked for ${LOCK_MINUTES} minutes after too many failed attempts.`, ErrorCode.ACCOUNT_LOCKED);
    }
    throw invalid();
  }

  failures.delete(emailKey(email));
  await db('iam.users').where({ id: u.id }).update({ failed_attempts: 0, locked_until: null, last_login_at: db.fn.now() });

  // New-device email (device = browser fingerprint of UA + optional device id)
  const fp = sha256(`${meta.deviceId ?? ''}|${meta.userAgent}`);
  const known = await db('iam.known_devices').where({ user_id: u.id, fingerprint: fp }).first();
  if (!known) {
    await db('iam.known_devices').insert({ user_id: u.id, fingerprint: fp });
    const first = await db('iam.known_devices').where({ user_id: u.id }).count<{ count: string }[]>('* as count').first();
    if (Number(first?.count ?? 0) > 1) {
      await queueEmail(db, { userId: u.id, email: u.email }, SYSTEM_EMAILS.newDevice.subject, 'New sign-in to your account',
        `We noticed a sign-in from a new device.\nTime: ${new Date().toISOString()}\nIP: ${meta.ip}\nDevice: ${meta.userAgent.slice(0, 120)}\n\nIf this was not you, contact the AMU immediately.`,
        `${config().APP_URL}/settings/security`, SYSTEM_EMAILS.newDevice.cta);
    }
  }

  const mfaVerified = !u.mfa_enabled && !config().MFA_REQUIRED;
  const s = await createSession(db, u.id, meta, { mfaVerified });
  await recordAudit(db, { ...actor, userId: u.id, sessionId: s.id }, { action: 'login', objectType: 'user', objectId: u.id });
  const pending: LoginResult['pending'] = !mfaVerified ? (u.mfa_enabled ? 'mfa' : 'mfa_enrol') : u.must_change_password ? 'password' : undefined;
  return { token: s.token, expiresAt: s.expiresAt, userId: u.id, pending };
}

export async function logout(db: Db, ctx: Ctx): Promise<void> {
  await revokeSession(db, ctx.sessionId, 'logout');
  await recordAudit(db, { userId: ctx.user.id, sessionId: ctx.sessionId, ip: ctx.ip, requestId: ctx.requestId }, { action: 'logout', objectType: 'user', objectId: ctx.user.id });
}

async function mfaFailure(db: Db, ctx: Ctx): Promise<never> {
  await recordAudit(db, { userId: ctx.user.id, sessionId: ctx.sessionId, ip: ctx.ip, requestId: ctx.requestId }, { action: 'mfa', objectType: 'user', objectId: ctx.user.id, reason: 'invalid code' });
  throw new AppError(401, 'That code is not valid', 'INVALID_MFA_CODE');
}

/** Second login step: TOTP or one-time recovery code. */
export async function verifyLoginMfa(db: Db, ctx: Ctx, code: string): Promise<void> {
  const via = await verifyMfaCode(db, ctx.user.id, code);
  if (!via) return mfaFailure(db, ctx);
  await markMfaVerified(db, ctx.sessionId);
  await recordAudit(db, { userId: ctx.user.id, sessionId: ctx.sessionId, ip: ctx.ip, requestId: ctx.requestId }, { action: 'mfa', objectType: 'user', objectId: ctx.user.id, reason: via === 'recovery' ? 'recovery code used' : 'verified' });
}

export const startMfaEnrolment = (db: Db, ctx: Ctx) => beginEnrolment(db, { id: ctx.user.id, email: ctx.user.email });

export async function confirmMfaEnrolment(db: Db, ctx: Ctx, code: string): Promise<string[]> {
  const recovery = await confirmEnrolment(db, ctx.user.id, code);
  await markMfaVerified(db, ctx.sessionId);
  await recordAudit(db, { userId: ctx.user.id, sessionId: ctx.sessionId, ip: ctx.ip, requestId: ctx.requestId }, { action: 'mfa', objectType: 'user', objectId: ctx.user.id, reason: 'enrolled' });
  return recovery;
}

/** Re-prompt before approvals, PII exports, matrix changes and period close. */
export async function stepUp(db: Db, ctx: Ctx, input: { code?: string; password?: string }): Promise<void> {
  const u = await db('iam.users').where({ id: ctx.user.id }).first();
  let ok = false;
  if (u.mfa_enabled) ok = !!input.code && !!(await verifyMfaCode(db, u.id, input.code));
  else ok = !!input.password && (await verifyPassword(u.password_hash, input.password));
  if (!ok) return mfaFailure(db, ctx);
  await grantStepUp(db, ctx.sessionId);
}

export async function changePassword(db: Db, ctx: Ctx, current: string, next: string): Promise<void> {
  const u = await db('iam.users').where({ id: ctx.user.id }).first();
  if (!(await verifyPassword(u.password_hash, current))) throw new AppError(400, 'Your current password is not correct', ErrorCode.VALIDATION_ERROR, [{ field: 'currentPassword', message: 'Incorrect password' }]);
  await setPassword(db, u, next);
  await revokeUserSessions(db, u.id, 'password changed', ctx.sessionId);
  await recordAudit(db, { userId: u.id, sessionId: ctx.sessionId, ip: ctx.ip, requestId: ctx.requestId }, { action: 'password_change', objectType: 'user', objectId: u.id });
}

async function setPassword(db: Db, u: { id: string; email: string; full_name: string; password_hash: string | null }, next: string): Promise<void> {
  const problems = passwordProblems(next, { email: u.email, fullName: u.full_name });
  if (problems.length) throw new AppError(400, problems[0]!, ErrorCode.PASSWORD_POLICY, problems.map((m) => ({ field: 'password', message: m })));
  if (u.password_hash && (await verifyPassword(u.password_hash, next))) throw new AppError(400, 'Choose a password you have not used before', ErrorCode.PASSWORD_POLICY);
  if (await wasRecentlyUsed(db, u.id, next)) throw new AppError(400, 'You cannot reuse one of your last 5 passwords', ErrorCode.PASSWORD_POLICY);
  // keep the outgoing password in history so it cannot be reused straight away
  if (u.password_hash) {
    const had = await db('iam.password_history').where({ user_id: u.id, password_hash: u.password_hash }).first('id');
    if (!had) await db('iam.password_history').insert({ user_id: u.id, password_hash: u.password_hash });
  }
  const hash = await hashPassword(next);
  await db('iam.users').where({ id: u.id }).update({
    password_hash: hash, must_change_password: false, password_changed_at: db.fn.now(), failed_attempts: 0, locked_until: null,
  });
  await db('iam.password_history').insert({ user_id: u.id, password_hash: hash });
}

export async function forgotPassword(db: Db, email: string, meta: RequestMeta): Promise<void> {
  const u = await db('iam.users').where({ email: email.trim().toLowerCase(), status: 'active' }).first();
  if (!u) return; // never reveal whether the account exists
  const token = randomToken(32);
  await db('iam.password_resets').insert({ user_id: u.id, token_hash: sha256(token), expires_at: new Date(Date.now() + 3600_000) });
  await queueEmail(db, { userId: u.id, email: u.email }, SYSTEM_EMAILS.reset.subject, 'Reset your password',
    'Use the button below to choose a new password. The link works once and expires in 1 hour. If you did not ask for this, ignore this email.',
    `${config().APP_URL}/reset-password?token=${token}`, SYSTEM_EMAILS.reset.cta);
  await recordAudit(db, { userId: u.id, ip: meta.ip, requestId: meta.requestId }, { action: 'password_change', objectType: 'user', objectId: u.id, reason: 'reset requested' });
}

export async function resetPassword(db: Db, token: string, next: string, meta: RequestMeta): Promise<void> {
  const r = await db('iam.password_resets').where({ token_hash: sha256(token) }).whereNull('used_at').first();
  if (!r || new Date(r.expires_at).getTime() < Date.now()) throw badRequest('This reset link is invalid or has expired');
  const u = await db('iam.users').where({ id: r.user_id }).first();
  await setPassword(db, u, next);
  await db('iam.password_resets').where({ id: r.id }).update({ used_at: db.fn.now() });
  await revokeUserSessions(db, u.id, 'password reset');
  await recordAudit(db, { userId: u.id, ip: meta.ip, requestId: meta.requestId }, { action: 'password_change', objectType: 'user', objectId: u.id, reason: 'reset completed' });
}

export async function acceptInvitation(db: Db, token: string, password: string, meta: RequestMeta): Promise<void> {
  const inv = await db('iam.invitations').where({ token_hash: sha256(token) }).whereNull('used_at').first();
  if (!inv || new Date(inv.expires_at).getTime() < Date.now()) throw badRequest('This invitation is invalid or has expired');
  const u = await db('iam.users').where({ id: inv.user_id }).first();
  await setPassword(db, u, password);
  await db('iam.users').where({ id: u.id }).update({ status: 'active', must_change_password: false });
  await db('iam.invitations').where({ id: inv.id }).update({ used_at: db.fn.now() });
  await recordAudit(db, { userId: u.id, ip: meta.ip, requestId: meta.requestId }, { action: 'update', objectType: 'user', objectId: u.id, reason: 'invitation accepted' });
}

/** Create an invitation token and queue the email. Returns the token (for tests / dev logging). */
export async function inviteUser(db: Db, userId: string, createdBy: string | null): Promise<string> {
  const u = await db('iam.users').where({ id: userId }).first();
  const token = randomToken(32);
  await db('iam.invitations').insert({ user_id: userId, token_hash: sha256(token), expires_at: new Date(Date.now() + 7 * 86400_000), created_by: createdBy });
  await queueEmail(db, { userId, email: u.email }, SYSTEM_EMAILS.invite.subject, 'Welcome to the County Asset Register',
    `An account has been created for you (${u.email}). Choose a password and set up your authenticator app to sign in. The link expires in 7 days.`,
    `${config().APP_URL}/accept-invitation?token=${token}`, SYSTEM_EMAILS.invite.cta);
  return token;
}
