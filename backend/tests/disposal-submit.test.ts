import { describe, it, expect, beforeAll } from 'vitest';
import { db, deptId, loginAs, DEMO, prepare, ctxFor, userId } from './helpers.js';
import { postRegistration } from '../src/modules/assets/assets.service.js';
import { registerAssetHandlers } from '../src/modules/assets/handlers.js';

describe('disposal: submitting for approval (#43)', () => {
  let assetId: string;

  beforeAll(async () => {
    registerAssetHandlers();
    await prepare();
    const daso = await loginAs(DEMO.dasoHealth);
    const reg = await daso.post('/api/v1/assets/registrations').send({
      docType: 'REG', ownerUnitId: await deptId('HEALTH'), classCode: 'ICT', description: 'Laptop to dispose', acquisitionCost: '80000.00',
    });
    const row = await db('assets.registration').where({ id: reg.body.id }).first();
    assetId = await db.transaction(async (trx) => postRegistration(trx, { ...row, state: 'approved' }, await ctxFor(DEMO.amuo)));
  });

  it('goes for approval, holds the asset for disposal under the submitter, and frees it when returned', async () => {
    const daso = await loginAs(DEMO.dasoHealth);
    const d = await daso.post('/api/v1/assets/disposals').send({ assetId, conditionAssessment: 'Beyond economic repair' });
    expect(d.status).toBe(201);

    const sub = await daso.post(`/api/v1/workflow/documents/DSP/${d.body.id}/submit`).set('Idempotency-Key', `dsp-${d.body.id}`).send({});
    expect(sub.status, JSON.stringify(sub.body)).toBeLessThan(300);

    expect((await db('assets.disposal').where({ id: d.body.id }).first()).state).toBe('in_approval');
    const asset = await db('assets.asset').where({ id: assetId }).first();
    expect(asset.lifecycle_status).toBe('held_for_disposal');
    expect(asset.updated_by).toBe(await userId(DEMO.dasoHealth));

    const withdraw = await daso.post(`/api/v1/workflow/documents/DSP/${d.body.id}/withdraw`).send({ kind: 'recall' });
    expect(withdraw.status, JSON.stringify(withdraw.body)).toBeLessThan(300);
    expect((await db('assets.asset').where({ id: assetId }).first()).lifecycle_status).toBe('active');
  });
});
