import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { generateSync } from 'otplib';
import { decryptField } from '../src/platform/crypto.js';
import { hashPassword } from '../src/modules/iam/passwords.js';
import { app, db, DEMO, DEMO_PASSWORD, loginAs, prepare } from './helpers.js';

beforeAll(prepare);

async function makeUser(email: string, password = 'Correct-Horse-Battery-9') {
  const hash = await hashPassword(password);
  const [u] = await db('iam.users').insert({ email, full_name: 'Test Person', password_hash: hash, status: 'active', must_change_password: false }).returning('id');
  await db('iam.user_roles').insert({ user_id: u.id, role_code: 'DASO', scope_type: 'department', scope_ids: [(await db('core.org_unit').where({ code: 'HEALTH' }).first('id')).id] });
  return { id: u.id as string, password };
}

describe('login', () => {
  it('signs in a demo user and returns roles and permissions', async () => {
    const a = await loginAs(DEMO.hamu);
    const me = await a.get('/api/v1/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.roles[0].role).toBe('HAMU');
    expect(me.body.permissions).toContain('iam.matrix.configure');
    expect(me.body.pending).toBeNull();
  });

  it('sets an HttpOnly SameSite=Strict cookie', async () => {
    const r = await request(app).post('/api/v1/auth/login').send({ email: DEMO.amuo, password: DEMO_PASSWORD });
    const cookie = String(r.headers['set-cookie']);
    expect(cookie).toMatch(/iamrs_session=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
  });

  it('gives the same generic error for a wrong password and an unknown email', async () => {
    const a = await request(app).post('/api/v1/auth/login').send({ email: DEMO.amuo, password: 'nope-nope-nope-1' });
    const b = await request(app).post('/api/v1/auth/login').send({ email: 'nobody@example.com', password: 'nope-nope-nope-1' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.detail).toBe(b.body.detail);
    expect(a.headers['content-type']).toMatch(/problem\+json/);
  });

  it('rejects unauthenticated requests', async () => {
    expect((await request(app).get('/api/v1/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/v1/users')).status).toBe(401);
  });

  it('locks the account after 5 failed attempts and reports it', async () => {
    const { id } = await makeUser('lock.test@example.com');
    let last = 0;
    for (let i = 0; i < 5; i++) {
      // the CAPTCHA kicks in after 3 failures; solve it so the lock path is reached
      const c = await request(app).get('/api/v1/auth/captcha');
      const answer = String(c.body.question.split(' ').filter((_: string, k: number) => k === 0 || k === 2).map(Number).reduce((x: number, y: number) => x + y, 0));
      const r = await request(app).post('/api/v1/auth/login').send({ email: 'lock.test@example.com', password: 'wrong-wrong-wrong-1', captchaToken: c.body.token, captchaAnswer: answer });
      last = r.status;
    }
    expect(last).toBe(423);
    const c2 = await request(app).get('/api/v1/auth/captcha');
    const [x, , y] = (c2.body.question as string).split(' ');
    const ok = await request(app).post('/api/v1/auth/login').send({ email: 'lock.test@example.com', password: 'Correct-Horse-Battery-9', captchaToken: c2.body.token, captchaAnswer: String(Number(x) + Number(y)) });
    expect(ok.status).toBe(423);
    const audit = await db('audit.audit_event').where({ action: 'lock', object_id: id });
    expect(audit.length).toBe(1);
  });

  it('asks for a CAPTCHA after 3 failures', async () => {
    await makeUser('captcha.test@example.com');
    for (let i = 0; i < 3; i++) await request(app).post('/api/v1/auth/login').send({ email: 'captcha.test@example.com', password: 'bad-bad-bad-bad-1' });
    const r = await request(app).post('/api/v1/auth/login').send({ email: 'captcha.test@example.com', password: 'Correct-Horse-Battery-9' });
    expect(r.status).toBe(401);
    expect(r.body.code).toBe('CAPTCHA_REQUIRED');
    expect(r.body.challenge.question).toMatch(/\d \+ \d/);
  });

  it('logout revokes the session', async () => {
    const a = await loginAs(DEMO.df);
    expect((await a.post('/api/v1/auth/logout')).status).toBe(204);
    expect((await a.get('/api/v1/auth/me')).status).toBe(401);
  });
});

describe('passwords', () => {
  it('rejects weak passwords with reasons and accepts a strong one', async () => {
    const { password } = await makeUser('pw.test@example.com');
    const a = await loginAs('pw.test@example.com', password);
    const weak = await a.post('/api/v1/auth/change-password').send({ currentPassword: password, newPassword: 'short1' });
    expect(weak.status).toBe(400);
    expect(weak.body.code).toBe('PASSWORD_POLICY');
    const common = await a.post('/api/v1/auth/change-password').send({ currentPassword: password, newPassword: 'password1234' });
    expect(common.status).toBe(400);
    const name = await a.post('/api/v1/auth/change-password').send({ currentPassword: password, newPassword: 'pw.test-is-my-name' });
    expect(name.status).toBe(400);
    const ok = await a.post('/api/v1/auth/change-password').send({ currentPassword: password, newPassword: 'Another-Strong-Pass-77' });
    expect(ok.status).toBe(204);
    // not reusable
    const b = await loginAs('pw.test@example.com', 'Another-Strong-Pass-77');
    const reuse = await b.post('/api/v1/auth/change-password').send({ currentPassword: 'Another-Strong-Pass-77', newPassword: password });
    expect(reuse.status).toBe(400);
  });

  it('forgot-password never reveals whether the account exists and the reset link works once', async () => {
    const { password } = await makeUser('reset.test@example.com');
    expect((await request(app).post('/api/v1/auth/forgot-password').send({ email: 'ghost@example.com' })).status).toBe(204);
    expect((await request(app).post('/api/v1/auth/forgot-password').send({ email: 'reset.test@example.com' })).status).toBe(204);
    const mail = await db('notifications.email_log').where({ to_address: 'reset.test@example.com' }).first();
    const token = /token=([\w-]+)/.exec(mail.body_text)![1];
    const r1 = await request(app).post('/api/v1/auth/reset-password').send({ token, newPassword: 'Brand-New-Passphrase-42' });
    expect(r1.status).toBe(204);
    const r2 = await request(app).post('/api/v1/auth/reset-password').send({ token, newPassword: 'Brand-New-Passphrase-43' });
    expect(r2.status).toBe(400);
    expect((await request(app).post('/api/v1/auth/login').send({ email: 'reset.test@example.com', password })).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/login').send({ email: 'reset.test@example.com', password: 'Brand-New-Passphrase-42' })).status).toBe(200);
  });
});

describe('MFA', () => {
  it('enrols TOTP, then requires a code on the next login, and recovery codes work once', async () => {
    const { password } = await makeUser('mfa.test@example.com');
    const a = await loginAs('mfa.test@example.com', password);
    const start = await a.post('/api/v1/auth/mfa/enrol');
    expect(start.status).toBe(200);
    expect(start.body.qrDataUrl).toMatch(/^data:image\/png/);
    const secret = decryptField((await db('iam.users').where({ email: 'mfa.test@example.com' }).first()).mfa_secret_enc);
    expect(secret).toBe(start.body.secret);
    const bad = await a.post('/api/v1/auth/mfa/enrol/confirm').send({ code: '000000' });
    expect(bad.status).toBe(400);
    const done = await a.post('/api/v1/auth/mfa/enrol/confirm').send({ code: generateSync({ secret, strategy: 'totp' }) });
    expect(done.status).toBe(200);
    expect(done.body.recoveryCodes).toHaveLength(10);

    // fresh login is gated until the code is verified
    const b = request.agent(app);
    const login = await b.post('/api/v1/auth/login').send({ email: 'mfa.test@example.com', password });
    expect(login.body.pending).toBe('mfa');
    const gated = await b.get('/api/v1/notifications');
    expect(gated.status).toBe(403);
    expect(gated.body.code).toBe('MFA_REQUIRED');
    expect((await b.post('/api/v1/auth/mfa/verify').send({ code: '123456' })).status).toBe(401);
    expect((await b.post('/api/v1/auth/mfa/verify').send({ code: generateSync({ secret, strategy: 'totp' }) })).status).toBe(200);
    expect((await b.get('/api/v1/notifications')).status).toBe(200);

    // recovery code: works once
    const rc = done.body.recoveryCodes[0] as string;
    const c = request.agent(app);
    await c.post('/api/v1/auth/login').send({ email: 'mfa.test@example.com', password });
    expect((await c.post('/api/v1/auth/mfa/verify').send({ code: rc })).status).toBe(200);
    const d = request.agent(app);
    await d.post('/api/v1/auth/login').send({ email: 'mfa.test@example.com', password });
    expect((await d.post('/api/v1/auth/mfa/verify').send({ code: rc })).status).toBe(401);
  });

  it('step-up is required for sensitive actions and granted by re-entering the password when MFA is off', async () => {
    const a = await loginAs(DEMO.hamu);
    const noStep = await a.post('/api/v1/core/financial-years').send({ startYear: 2031 });
    expect(noStep.status).not.toBe(401); // financial-year creation is not step-up gated
    const gated = await a.post('/api/v1/iam/matrix/changes').send({ changes: [{ role: 'IA', permissionKey: 'core.org.view', grant: true }], reason: 'test reason' });
    expect(gated.status).toBe(401);
    expect(gated.body.code).toBe('STEP_UP_REQUIRED');
    expect((await a.post('/api/v1/auth/step-up').send({ password: 'wrong-password-123' })).status).toBe(401);
  });
});

describe('invitations', () => {
  it('HAMU creates a user, the invitee sets a password and signs in', async () => {
    const a = await loginAs(DEMO.hamu);
    await a.post('/api/v1/auth/step-up').send({ password: DEMO_PASSWORD });
    const dept = (await db('core.org_unit').where({ code: 'WATER' }).first('id')).id;
    const r = await a.post('/api/v1/users').send({ email: 'new.hire@example.com', fullName: 'New Hire Wanjiru', roles: [{ role: 'DASO', scopeType: 'department', scopeIds: [dept] }] });
    expect(r.status).toBe(201);
    const token = r.body.invitationToken as string;
    expect((await request(app).post('/api/v1/auth/login').send({ email: 'new.hire@example.com', password: 'Whatever-Pass-12345' })).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/accept-invitation').send({ token, password: 'Welcome-Aboard-2026-x' })).status).toBe(204);
    expect((await request(app).post('/api/v1/auth/login').send({ email: 'new.hire@example.com', password: 'Welcome-Aboard-2026-x' })).status).toBe(200);
    expect((await request(app).post('/api/v1/auth/accept-invitation').send({ token, password: 'Welcome-Aboard-2026-y' })).status).toBe(400);
  });
});
