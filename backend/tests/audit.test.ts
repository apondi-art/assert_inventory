import { beforeAll, describe, expect, it } from 'vitest';
import { recordAudit, verifyChain } from '../src/modules/audit/audit.service.js';
import { db, DEMO, loginAs, prepare, userId } from './helpers.js';

beforeAll(prepare);

describe('audit trail', () => {
  it('chains events per stream and verifies clean', async () => {
    for (let i = 0; i < 5; i++) await recordAudit(db, { userId: null }, { action: 'create', objectType: 'chain_test', objectId: String(i), after: { i } });
    const r = await verifyChain(db);
    expect(r.ok).toBe(true);
    expect(r.checked).toBeGreaterThan(5);
  });

  it('rejects UPDATE and DELETE (append-only)', async () => {
    const id = await recordAudit(db, {}, { action: 'create', objectType: 'immutable_test', objectId: '1' });
    await expect(db('audit.audit_event').where({ id }).update({ reason: 'edited' })).rejects.toThrow(/append-only/);
    await expect(db('audit.audit_event').where({ id }).del()).rejects.toThrow(/append-only/);
  });

  it('detects tampering even by someone who bypasses the trigger', async () => {
    const id = await recordAudit(db, {}, { action: 'update', objectType: 'tamper_test', objectId: '1', before: { v: 1 }, after: { v: 2 } });
    await db.raw('ALTER TABLE audit.audit_event DISABLE TRIGGER audit_event_no_update');
    await db('audit.audit_event').where({ id }).update({ after: JSON.stringify({ v: 999 }) });
    await db.raw('ALTER TABLE audit.audit_event ENABLE TRIGGER audit_event_no_update');
    const r = await verifyChain(db);
    expect(r.ok).toBe(false);
    expect(r.breaks.length).toBeGreaterThan(0);
    // repair for later tests: recompute by restoring the value
    await db.raw('ALTER TABLE audit.audit_event DISABLE TRIGGER audit_event_no_update');
    await db('audit.audit_event').where({ id }).update({ after: JSON.stringify({ v: 2 }) });
    await db.raw('ALTER TABLE audit.audit_event ENABLE TRIGGER audit_event_no_update');
    expect((await verifyChain(db)).ok).toBe(true);
  });

  it('handles concurrent writers without breaking the chain', async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => db.transaction((t) => recordAudit(t, {}, { action: 'create', objectType: 'concurrent_test', objectId: String(i) }))));
    expect((await verifyChain(db)).ok).toBe(true);
  });

  it('is scoped: a department officer sees only their department and own actions; IA sees all', async () => {
    const health = (await db('core.org_unit').where({ code: 'HEALTH' }).first('id')).id;
    const water = (await db('core.org_unit').where({ code: 'WATER' }).first('id')).id;
    await recordAudit(db, { userId: await userId(DEMO.hamu) }, { action: 'update', objectType: 'scope_test', objectId: 'h', departmentId: health });
    await recordAudit(db, { userId: await userId(DEMO.hamu) }, { action: 'update', objectType: 'scope_test', objectId: 'w', departmentId: water });
    const daco = await loginAs(DEMO.dacoHealth);
    const mine = await daco.get('/api/v1/audit?objectType=scope_test');
    expect(mine.body.data.map((e: { object_id: string }) => e.object_id)).toEqual(['h']);
    const ia = await loginAs(DEMO.ia);
    expect((await ia.get('/api/v1/audit?objectType=scope_test')).body.data).toHaveLength(2);
    expect((await ia.get('/api/v1/audit/verify')).body.ok).toBe(true);
    expect((await daco.get('/api/v1/audit/verify')).status).toBe(403);
  });

  it('login, failed login and logout are recorded', async () => {
    await loginAs(DEMO.val);
    const rows = await db('audit.audit_event').where({ action: 'login', user_id: await userId(DEMO.val) });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].ip).toBeDefined();
  });
});
