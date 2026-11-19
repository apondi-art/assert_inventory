import { z } from 'zod';
import { cookieSecure, config } from '../../platform/config.js';
import { db, txCommitOnError } from '../../platform/db.js';
import { api, invalidateUser } from '../../platform/http.js';
import { invalidState } from '../../platform/errors.js';
import { emailStr } from '../../platform/schemas.js';
import { keysForRole } from './permissions.js';
import { SESSION_COOKIE } from './sessions.js';
import * as auth from './auth.service.js';
import { RoleInfo } from '../../contracts/roles.js';
import type { Ctx } from '../../platform/context.js';

const a = api('/auth');
export const authRouter = a.router;

function sessionPayload(ctx: Ctx) {
  const perms = new Set<string>();
  for (const g of ctx.user.grants) for (const k of keysForRole(g.role)) perms.add(k);
  for (const g of ctx.user.extraGrants) perms.add(g.permissionKey);
  return {
    user: {
      id: ctx.user.id,
      email: ctx.user.email,
      fullName: ctx.user.fullName,
      mfaEnabled: ctx.user.mfaEnabled,
      homeUnitId: ctx.user.homeUnitId,
      roles: ctx.user.grants.map((g) => ({
        role: g.role,
        name: RoleInfo[g.role].name,
        scopeType: g.scopeType,
        scopeIds: g.scopeIds,
        actingForName: g.actingForName ?? null,
      })),
    },
    permissions: [...perms].sort(),
    pending: ctx.pending ?? null,
    stepUpValid: ctx.stepUpValid,
    mfaRequired: config().MFA_REQUIRED,
  };
}

const setCookie = (res: import('express').Response, token: string, expires: Date) =>
  res.cookie(SESSION_COOKIE, token, { httpOnly: true, secure: cookieSecure(), sameSite: 'strict', path: '/', expires });

a.post('/login', {
  summary: 'Sign in with email and password',
  public: true,
  status: 200,
  rateLimit: { windowMs: 60_000, max: 20 },
  body: z.object({ email: z.string().trim().min(3), password: z.string().min(1).max(200), captchaToken: z.string().optional(), captchaAnswer: z.string().optional() }),
  handler: async ({ body, req, res }) => {
    const meta = { requestId: (req as { id?: string }).id ?? '', ip: req.ip ?? '', userAgent: String(req.headers['user-agent'] ?? ''), deviceId: req.headers['x-device-id'] as string | undefined };
    const r = await txCommitOnError((trx) => auth.login(trx, body, meta));
    setCookie(res, r.token, r.expiresAt);
    return { ok: true, pending: r.pending ?? null };
  },
});

a.post('/logout', {
  summary: 'Sign out', allowPending: true, status: 204,
  handler: async ({ ctx, res }) => {
    await db.transaction((trx) => auth.logout(trx, ctx));
    res.clearCookie(SESSION_COOKIE, { path: '/' });
  },
});

a.get('/me', {
  summary: 'Current user, roles and permissions', allowPending: true, status: 200,
  handler: ({ ctx }) => sessionPayload(ctx),
});

a.post('/mfa/verify', {
  summary: 'Second login step: authenticator or recovery code', allowPending: true, status: 200,
  rateLimit: { windowMs: 60_000, max: 10 },
  body: z.object({ code: z.string().min(6).max(32) }),
  handler: async ({ ctx, body }) => {
    await txCommitOnError((trx) => auth.verifyLoginMfa(trx, ctx, body.code));
    invalidateUser(ctx.user.id);
    return { ok: true };
  },
});

a.post('/mfa/enrol', {
  summary: 'Begin authenticator enrolment (returns QR)', allowPending: true, status: 200,
  handler: async ({ ctx }) => {
    if (ctx.pending === 'mfa') throw invalidState('MFA is already enabled; verify with your code');
    const r = await db.transaction((trx) => auth.startMfaEnrolment(trx, ctx));
    return { qrDataUrl: r.qrDataUrl, otpauthUri: r.otpauthUri, secret: r.secret };
  },
});

a.post('/mfa/enrol/confirm', {
  summary: 'Confirm enrolment with a code; returns one-time recovery codes', allowPending: true, status: 200,
  body: z.object({ code: z.string().min(6).max(8) }),
  handler: async ({ ctx, body }) => {
    const recoveryCodes = await db.transaction((trx) => auth.confirmMfaEnrolment(trx, ctx, body.code));
    invalidateUser(ctx.user.id);
    return { recoveryCodes };
  },
});

a.post('/step-up', {
  summary: 'Re-enter MFA code (or password if MFA is off) before a sensitive action', status: 200,
  rateLimit: { windowMs: 60_000, max: 10 },
  body: z.object({ code: z.string().optional(), password: z.string().optional() }),
  handler: async ({ ctx, body }) => {
    await txCommitOnError((trx) => auth.stepUp(trx, ctx, body));
    return { ok: true };
  },
});

a.post('/change-password', {
  summary: 'Change your password', allowPending: true, status: 204,
  body: z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(1).max(200) }),
  handler: async ({ ctx, body }) => {
    if (ctx.pending === 'mfa' || ctx.pending === 'mfa_enrol') throw invalidState('Complete MFA first');
    await db.transaction((trx) => auth.changePassword(trx, ctx, body.currentPassword, body.newPassword));
    invalidateUser(ctx.user.id);
  },
});

a.post('/forgot-password', {
  summary: 'Request a password reset email', public: true, status: 204,
  rateLimit: { windowMs: 60_000, max: 5 },
  body: z.object({ email: emailStr }),
  handler: async ({ body, req }) => {
    await db.transaction((trx) => auth.forgotPassword(trx, body.email, { requestId: '', ip: req.ip ?? '', userAgent: '' }));
  },
});

a.post('/reset-password', {
  summary: 'Complete a password reset', public: true, status: 204,
  rateLimit: { windowMs: 60_000, max: 10 },
  body: z.object({ token: z.string().min(10), newPassword: z.string().min(1).max(200) }),
  handler: async ({ body, req }) => {
    await db.transaction((trx) => auth.resetPassword(trx, body.token, body.newPassword, { requestId: '', ip: req.ip ?? '', userAgent: '' }));
  },
});

a.post('/accept-invitation', {
  summary: 'Accept an invitation and set a password', public: true, status: 204,
  rateLimit: { windowMs: 60_000, max: 10 },
  body: z.object({ token: z.string().min(10), password: z.string().min(1).max(200) }),
  handler: async ({ body, req }) => {
    await db.transaction((trx) => auth.acceptInvitation(trx, body.token, body.password, { requestId: '', ip: req.ip ?? '', userAgent: '' }));
  },
});

a.get('/captcha', {
  summary: 'Fetch a fresh sign-in challenge', public: true, status: 200,
  handler: () => auth.makeCaptcha(),
});
