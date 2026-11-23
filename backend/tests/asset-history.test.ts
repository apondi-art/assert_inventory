import { describe, it, expect, beforeAll } from 'vitest';
import { db, deptId, loginAs, DEMO, prepare, ctxFor } from './helpers.js';
import { postRegistration } from '../src/modules/assets/assets.service.js';
import { registerAssetHandlers } from '../src/modules/assets/handlers.js';

describe('asset history', () => {
  let healthId: string;
  beforeAll(async () => { registerAssetHandlers(); await prepare(); healthId = await deptId('HEALTH'); });

  it('merges registration, ledger, maintenance and sign-out events, newest first, with who did each', async () => {
    const officer = await loginAs(DEMO.dasoHealth);
    const reg = await officer.post('/api/v1/assets/registrations').send({
      docType: 'REG', ownerUnitId: healthId, classCode: 'ICT', description: 'History test laptop', acquisitionCost: '120000.00',
    });
    expect(reg.status).toBe(201);

    const ctx = await ctxFor(DEMO.amuo);
    const row = await db('assets.registration').where({ id: reg.body.id }).first();
    const assetId = await db.transaction((trx) => postRegistration(trx, { ...row, state: 'approved' }, ctx));

    const amuo = await loginAs(DEMO.amuo);
    expect((await amuo.post('/api/v1/assets/maintenance-logs').send({ assetId, maintenanceDate: '2026-11-23', description: 'Screen replaced', cost: '8500.00', contractor: 'FixIt Ltd' })).status).toBe(201);

    const ver = await amuo.post('/api/v1/tagging/verifications').send({ assetId, result: 'found', notes: 'Seen in the ICT store' });
    expect(ver.status).toBe(201);

    const h = await amuo.get(`/api/v1/assets/assets/${assetId}/history`);
    expect(h.status).toBe(200);
    const titles = h.body.map((e: any) => e.title);
    expect(titles).toEqual(expect.arrayContaining(['Registration created', 'Cost recorded', 'Maintenance logged', 'Verified: Found']));
    const created = h.body.find((e: any) => e.title === 'Registration created');
    expect(created.actor).toBe('Peter Owino');
    const maint = h.body.find((e: any) => e.kind === 'maintenance');
    expect(maint.detail).toContain('Screen replaced');
    const times = h.body.map((e: any) => e.at);
    expect([...times].sort().reverse()).toEqual(times);
  });
});
