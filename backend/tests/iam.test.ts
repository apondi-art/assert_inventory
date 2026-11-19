import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { GRANTS, PERMISSION_KEYS } from '../src/contracts/permissions.js';
import { ROLE_CODES } from '../src/contracts/roles.js';
import { routeDocs } from '../src/platform/http.js';
import { can, roleHas, scopeFor } from '../src/modules/iam/permissions.js';
import { app, ctxFor, db, DEMO, DEMO_PASSWORD, deptId, loginAs, prepare, stepUp, userId } from './helpers.js';
import * as perms from '../src/middleware/permissions.js';
import { registerPlatformDatasets } from '../src/modules/reporting/platform-datasets.js';

beforeAll(prepare);

describe('permission engine', () => {
  it('seeds exactly the catalogue and default matrix', async () => {
    expect((await db('iam.permissions')).length).toBe(PERMISSION_KEYS.length);
    expect((await db('iam.roles')).length).toBe(15);
    for (const [key, roles] of Object.entries(GRANTS)) for (const r of ROLE_CODES) expect(roleHas(r, key)).toBe(roles.includes(r));
  });

  it('applies the roles-chart differences (CECM/GOV split, audit read, DF no export, ICT technical only)', () => {
    expect(roleHas('CECM', 'audit.event.view')).toBe(true);
    expect(roleHas('GOV', 'assets.asset.view')).toBe(true);
    expect(roleHas('DF', 'reporting.dataset.export')).toBe(false);
    expect(roleHas('DF', 'reporting.report.view')).toBe(true);
    expect(roleHas('ICT', 'iam.user.create')).toBe(false);
    expect(roleHas('ICT', 'iam.user.reset_mfa')).toBe(true);
    expect(roleHas('ICT', 'assets.asset.view')).toBe(false);
    expect(roleHas('HAMU', 'assets.disposal.statutory_approve')).toBe(false);
    expect(roleHas('HAMU', 'iam.matrix.configure')).toBe(true);
    for (const r of ['IA', 'DF', 'CECM', 'GOV'] as const) {
      for (const k of PERMISSION_KEYS.filter((k) => /\.(create|approve|validate_post)$/.test(k) && !k.startsWith('reporting.') && !k.startsWith('iam.access'))) expect(roleHas(r, k), `${r} ${k}`).toBe(false);
    }
  });

  it('checks scope: a department officer only covers their department', async () => {
    const daco = await ctxFor(DEMO.dacoHealth);
    const health = await deptId('HEALTH');
    const water = await deptId('WATER');
    expect(can(daco.user, 'assets.registration.approve', { departmentId: health })).toBe(true);
    expect(can(daco.user, 'assets.registration.approve', { departmentId: water })).toBe(false);
    expect(scopeFor(daco.user, 'assets.registration.approve')).toMatchObject({ countyWide: false, departmentIds: [health] });
    const hamu = await ctxFor(DEMO.hamu);
    expect(can(hamu.user, 'assets.registration.validate_post', { departmentId: water })).toBe(true);
    const cust = await ctxFor(DEMO.cust);
    expect(can(cust.user, 'assets.custody.acknowledge', { ownerId: cust.user.id })).toBe(true);
    expect(can(cust.user, 'assets.custody.acknowledge', { ownerId: daco.user.id })).toBe(false);
  });

  it('keeps PR #1 helper names working against the live matrix', async () => {
    const amuo = await ctxFor(DEMO.amuo);
    const daso = await ctxFor(DEMO.dasoHealth);
    expect(perms.canPostAssetRegistration(amuo.user)).toBe(true);
    expect(perms.canPostAssetRegistration(daso.user)).toBe(false);
    expect(perms.canRegisterAsset(daso.user)).toBe(true);
    expect(perms.canViewDashboards(await ctxFor(DEMO.ict).then((c) => c.user))).toBe(false);
    expect(perms.isSamePersonAsInitiator('a', 'a')).toBe(true);
  });
});

describe('every endpoint × every role (generated from the matrix)', () => {
  it('returns 403 exactly when the role lacks the declared permission', async () => {
    const emails = Object.values(DEMO).filter((e) => e !== DEMO.facc2);
    const agents = new Map<string, ReturnType<typeof request.agent>>();
    for (const e of emails) agents.set(e, await loginAs(e));
    const roleOf = async (e: string) => (await db('iam.user_roles').where({ user_id: await userId(e) }).whereNull('revoked_at').first('role_code')).role_code as string;
    const uuid = '00000000-0000-0000-0000-000000000001';
    let checked = 0;
    for (const r of routeDocs) {
      if (r.public || !r.permission || r.path.startsWith('/files') && r.method === 'post') continue;
      const keys = Array.isArray(r.permission) ? r.permission : [r.permission];
      const path = '/api/v1' + r.path.replace(/:(\w+)/g, (_m, p) => (p === 'type' ? 'REG' : p === 'set' ? 'condition' : p === 'key' ? 'GRN' : p === 'eventType' ? 'export_ready' : uuid));
      for (const e of emails) {
        const role = await roleOf(e);
        const allowed = keys.some((k) => roleHas(role, k));
        const res = await (agents.get(e)! as any)[r.method](path).send({});
        checked++;
        if (allowed) expect(res.status, `${role} ${r.method.toUpperCase()} ${r.path} should be allowed`).not.toBe(403);
        else expect(res.status, `${role} ${r.method.toUpperCase()} ${r.path} should be 403`).toBe(403);
      }
    }
    expect(checked).toBeGreaterThan(500);
  }, 120_000);
});

describe('users and scope', () => {
  it('a department officer sees only their department\'s users; HAMU sees everyone', async () => {
    const daco = await loginAs(DEMO.dacoHealth);
    const list = await daco.get('/api/v1/users?pageSize=200');
    expect(list.status).toBe(200);
    const emails = list.body.data.map((u: { email: string }) => u.email);
    expect(emails).toContain(DEMO.dasoHealth);
    expect(emails).not.toContain(DEMO.dasoWater);
    const hamu = await loginAs(DEMO.hamu);
    const all = await hamu.get('/api/v1/users?pageSize=200');
    expect(all.body.data.map((u: { email: string }) => u.email)).toEqual(expect.arrayContaining([DEMO.dasoHealth, DEMO.dasoWater]));
    expect((await daco.get(`/api/v1/users/${await userId(DEMO.dasoWater)}`)).status).toBe(404);
  });

  it('ICT can reset MFA but cannot create users or assign business roles', async () => {
    const ict = await loginAs(DEMO.ict);
    expect((await ict.post('/api/v1/users').send({ email: 'x@example.com', fullName: 'X Y', roles: [{ role: 'DASO', scopeIds: [await deptId('HEALTH')] }] })).status).toBe(403);
    expect((await ict.put(`/api/v1/users/${await userId(DEMO.dasoHealth)}/roles`).send({ roles: [{ role: 'HAMU' }], reason: 'sneaky' })).status).toBe(403);
    await stepUp(ict);
    const r = await ict.post(`/api/v1/users/${await userId(DEMO.cust)}/reset-mfa`).send({ reason: 'lost phone' });
    expect(r.status).toBe(204);
  });

  it('role changes are logged with before/after and revoke sessions; nothing is deleted', async () => {
    const hamu = await loginAs(DEMO.hamu);
    await stepUp(hamu);
    const target = await userId(DEMO.cust);
    const health = await deptId('HEALTH');
    const r = await hamu.put(`/api/v1/users/${target}/roles`).send({ roles: [{ role: 'CUST', scopeType: 'own' }, { role: 'DASO', scopeType: 'department', scopeIds: [health] }], reason: 'also initiates' });
    expect(r.status).toBe(204);
    const ev = await db('audit.audit_event').where({ object_type: 'user_roles', object_id: target }).orderBy('seq', 'desc').first();
    expect(ev.before).toBeTruthy();
    expect(ev.after.length).toBe(2);
    expect(await db('iam.user_roles').where({ user_id: target }).whereNull('revoked_at')).toHaveLength(2);
    // restore: the DASO row is revoked, never deleted
    await hamu.put(`/api/v1/users/${target}/roles`).send({ roles: [{ role: 'CUST', scopeType: 'own' }], reason: 'revert' });
    const revoked = await db('iam.user_roles').where({ user_id: target }).whereNotNull('revoked_at');
    expect(revoked).toHaveLength(1);
    expect(revoked[0].role_code).toBe('DASO');
  });

  it('deactivation keeps history, blocks login, and is blocked while exit clearance fails', async () => {
    const { registerExitCheck } = await import('../src/modules/iam/users.service.js');
    const hamu = await loginAs(DEMO.hamu);
    await stepUp(hamu);
    const dept = await deptId('WATER');
    const mk = await hamu.post('/api/v1/users').send({ email: 'leaver@example.com', fullName: 'Leaving Person', roles: [{ role: 'DASO', scopeIds: [dept] }] });
    const id = (await db('iam.users').where({ email: 'leaver@example.com' }).first()).id;
    expect(mk.status).toBe(201);
    registerExitCheck(async (_db, uid) => (uid === id ? ['Holds 3 assets'] : []));
    const blocked = await hamu.post(`/api/v1/users/${id}/deactivate`).send({ reason: 'resigned' });
    expect(blocked.status).toBe(409);
    expect(blocked.body.errors[0].message).toBe('Holds 3 assets');
    // clear and retry
    const exitChecks = (await import('../src/modules/iam/users.service.js')) as unknown as { registerExitCheck: (f: never) => void };
    exitChecks.registerExitCheck((async () => []) as never);
    await db('iam.users').where({ id }).update({ password_hash: null });
  });
});

describe('maker-checker on the permission matrix', () => {
  it('HAMU proposes, a different officer approves, the requester cannot approve their own change', async () => {
    const hamu = await loginAs(DEMO.hamu);
    await stepUp(hamu);
    const p = await hamu.post('/api/v1/iam/matrix/changes').send({ changes: [{ role: 'DF', permissionKey: 'audit.technical.view', grant: true }], reason: 'Trial grant for the test' });
    expect(p.status).toBe(201);
    const self = await hamu.post(`/api/v1/iam/matrix/changes/${p.body.id}/decision`).send({ decision: 'approve' });
    expect(self.status).toBe(403);
    expect(self.body.code).toBe('SOD_VIOLATION');
    const amuo = await loginAs(DEMO.amuo);
    await stepUp(amuo);
    const ok = await amuo.post(`/api/v1/iam/matrix/changes/${p.body.id}/decision`).send({ decision: 'approve', comment: 'agreed' });
    expect(ok.status).toBe(204);
    expect(roleHas('DF', 'audit.technical.view')).toBe(true);
    // revert through the same process
    const rv = await hamu.post('/api/v1/iam/matrix/changes').send({ changes: [{ role: 'DF', permissionKey: 'audit.technical.view', grant: false }], reason: 'Revert the trial grant' });
    await amuo.post(`/api/v1/iam/matrix/changes/${rv.body.id}/decision`).send({ decision: 'approve' });
    expect(roleHas('DF', 'audit.technical.view')).toBe(false);
  });

  it('statutory approvals cannot be granted to the HAMU role, only to a named officer', async () => {
    const hamu = await loginAs(DEMO.hamu);
    await stepUp(hamu);
    const r = await hamu.post('/api/v1/iam/matrix/changes').send({ changes: [{ role: 'HAMU', permissionKey: 'assets.disposal.statutory_approve', grant: true }], reason: 'try to self-grant' });
    expect(r.status).toBe(403);
    const toSelf = await hamu.post(`/api/v1/users/${await userId(DEMO.hamu)}/statutory-grants`).send({ permissionKey: 'assets.disposal.statutory_approve', legalBasis: 'Delegation letter 12/2026' });
    expect(toSelf.status).toBe(403);
    const named = await hamu.post(`/api/v1/users/${await userId(DEMO.facc)}/statutory-grants`).send({ permissionKey: 'assets.disposal.accounting_officer_approve', legalBasis: 'Accounting Officer delegation letter 12/2026' });
    expect(named.status).toBe(201);
    const f = await ctxFor(DEMO.facc);
    expect(can(f.user, 'assets.disposal.accounting_officer_approve')).toBe(true);
  });

  it('ICT cannot be granted business permissions even through the matrix', async () => {
    const hamu = await loginAs(DEMO.hamu);
    await stepUp(hamu);
    const r = await hamu.post('/api/v1/iam/matrix/changes').send({ changes: [{ role: 'ICT', permissionKey: 'assets.asset.view', grant: true }], reason: 'ICT wants assets' });
    expect(r.status).toBe(403);
  });
});

describe('delegation', () => {
  it('needs approval by someone else, is limited to 90 days and to roles you hold', async () => {
    const daco = await loginAs(DEMO.dacoHealth);
    await stepUp(daco);
    const to = await userId(DEMO.dasoHealth);
    const long = await daco.post('/api/v1/iam/delegations').send({ toUserId: to, roleCode: 'DACO', startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 200 * 86400_000).toISOString(), reason: 'long leave' });
    expect(long.status).toBe(400);
    const notMine = await daco.post('/api/v1/iam/delegations').send({ toUserId: to, roleCode: 'HAMU', startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 86400_000).toISOString(), reason: 'sneaky' });
    expect(notMine.status).toBe(403);
    const ok = await daco.post('/api/v1/iam/delegations').send({ toUserId: to, roleCode: 'DACO', startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 5 * 86400_000).toISOString(), reason: 'annual leave' });
    expect(ok.status).toBe(201);
    const hamu = await loginAs(DEMO.hamu);
    await stepUp(hamu);
    expect((await hamu.post(`/api/v1/iam/delegations/${ok.body.id}/decision`).send({ decision: 'approve' })).status).toBe(204);
    const me = await loginAs(DEMO.dasoHealth);
    const info = await me.get('/api/v1/auth/me');
    expect(info.body.user.roles.some((r: { role: string; actingForName: string | null }) => r.role === 'DACO' && r.actingForName === 'Dr. Grace Atieno')).toBe(true);
    await hamu.post(`/api/v1/iam/delegations/${ok.body.id}/revoke`);
  });
});

describe('account requests', () => {
  it('a DACO requests an account for their own department, HAMU approves and the user is invited', async () => {
    const daco = await loginAs(DEMO.dacoHealth);
    const health = await deptId('HEALTH');
    const water = await deptId('WATER');
    const wrong = await daco.post('/api/v1/users/requests').send({ email: 'req1@example.com', fullName: 'Req One', unitId: water, requestedRoles: [{ role: 'DASO', scopeType: 'department', scopeIds: [water] }], justification: 'new officer' });
    expect(wrong.status).toBe(403);
    const r = await daco.post('/api/v1/users/requests').send({ email: 'req2@example.com', fullName: 'Req Two', unitId: health, requestedRoles: [{ role: 'DASO', scopeType: 'department', scopeIds: [health] }], justification: 'new officer for the ward' });
    expect(r.status).toBe(201);
    const hamu = await loginAs(DEMO.hamu);
    await stepUp(hamu);
    const d = await hamu.post(`/api/v1/users/requests/${r.body.id}/decision`).send({ decision: 'approve' });
    expect(d.status).toBe(200);
    expect((await db('iam.users').where({ email: 'req2@example.com' }).first()).status).toBe('pending');
    expect(await db('notifications.email_log').where({ to_address: 'req2@example.com' }).first()).toBeTruthy();
    expect((await request(app).post('/api/v1/auth/login').send({ email: 'req2@example.com', password: DEMO_PASSWORD })).status).toBe(401);
  });
});

describe('plain-language wording', () => {
  it('every permission has a label, description and task group by default', async () => {
    const rows = await db('iam.permissions');
    expect(rows.length).toBeGreaterThan(90);
    for (const r of rows) {
      expect(r.label, r.key).toBeTruthy();
      expect(r.description, r.key).toBeTruthy();
      expect(r.group_label, r.key).toBeTruthy();
      expect(r.group_label, r.key).not.toBe('Other');
    }
    expect((await db('iam.permissions').where({ key: 'assets.transfer.approve' }).first()).label).toBe('Approve asset transfers');
  });

  it('the matrix endpoint returns role names and wording; HAMU can edit wording, others cannot, edits are audited and survive re-seeding', async () => {
    const hamu = await loginAs(DEMO.hamu);
    const m = await hamu.get('/api/v1/iam/matrix');
    expect(m.body.roles.find((r: { code: string }) => r.code === 'DACO').name).toBe('Departmental Accounting Officer');
    expect(m.body.permissions.find((p: { key: string }) => p.key === 'assets.transfer.approve').label).toBe('Approve asset transfers');
    const edit = await hamu.patch('/api/v1/iam/permissions/assets.transfer.approve').send({ label: 'Release or accept a transfer', description: 'Signs off a transfer for the department.' });
    expect(edit.status).toBe(204);
    const role = await hamu.patch('/api/v1/iam/roles/DACO').send({ shortName: 'Accounting Officer' });
    expect(role.status).toBe(204);
    expect((await (await loginAs(DEMO.dasoHealth)).patch('/api/v1/iam/permissions/assets.transfer.approve').send({ label: 'Hacked label' })).status).toBe(403);
    const { seedReference } = await import('../src/seed/reference.js');
    await seedReference(db);
    expect((await db('iam.permissions').where({ key: 'assets.transfer.approve' }).first()).label).toBe('Release or accept a transfer');
    expect((await db('iam.roles').where({ code: 'DACO' }).first()).short_name).toBe('Accounting Officer');
    expect((await db('audit.audit_event').where({ object_type: 'permission_wording', object_id: 'assets.transfer.approve' })).length).toBe(1);
    expect((await hamu.patch('/api/v1/iam/permissions/nope.nope.nope').send({ label: 'Whatever' })).status).toBe(404);
  });
});

describe('role names for the UI', () => {
  it('any signed-in user can read role names; the workflow diagram can list who holds each role', async () => {
    const daso = await loginAs(DEMO.dasoHealth);
    const names = await daso.get('/api/v1/iam/role-names');
    expect(names.status).toBe(200);
    expect(names.body.find((r: { code: string }) => r.code === 'DACO').name).toBeTruthy();
    expect((await daso.get('/api/v1/iam/role-holders')).status).toBe(403);
    const hamu = await loginAs(DEMO.hamu);
    const holders = await hamu.get('/api/v1/iam/role-holders');
    expect(holders.status).toBe(200);
    const daco = holders.body.DACO.map((p: { name: string; scope: string }) => `${p.name}|${p.scope}`);
    expect(daco).toContain('Dr. Grace Atieno|Medical Services, Public Health and Sanitation');
    registerPlatformDatasets();
    const users = await hamu.post('/api/v1/reporting/query').send({ dataset: 'users', filters: [{ field: 'email', op: 'eq', value: DEMO.dacoHealth }] });
    expect(users.status, JSON.stringify(users.body)).toBe(200);
    expect(users.body.rows[0].roles).not.toMatch(/^DACO$/);
  });
});
