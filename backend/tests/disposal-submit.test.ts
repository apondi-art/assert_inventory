import { describe, it, expect, beforeAll } from 'vitest';
import { db, deptId, loginAs, DEMO, prepare, ctxFor, userId } from './helpers.js';
import { createLoss, postDisposal, postLoss, postRegistration } from '../src/modules/assets/assets.service.js';
import { registerAssetHandlers } from '../src/modules/assets/handlers.js';

async function newAsset(description: string): Promise<string> {
  const daso = await loginAs(DEMO.dasoHealth);
  const reg = await daso.post('/api/v1/assets/registrations').send({
    docType: 'REG', ownerUnitId: await deptId('HEALTH'), classCode: 'ICT', description, acquisitionCost: '80000.00',
  });
  const row = await db('assets.registration').where({ id: reg.body.id }).first();
  return db.transaction(async (trx) => postRegistration(trx, { ...row, state: 'approved' }, await ctxFor(DEMO.amuo)));
}

const submit = (agent: Awaited<ReturnType<typeof loginAs>>, id: string) =>
  agent.post(`/api/v1/workflow/documents/DSP/${id}/submit`).set('Idempotency-Key', `dsp-${id}-${Date.now()}`).send({});

describe('disposal: submitting for approval (#43)', () => {
  let assetId: string;

  beforeAll(async () => {
    registerAssetHandlers();
    await prepare();
    assetId = await newAsset('Laptop to dispose');
  });

  it('goes for approval, holds the asset for disposal under the submitter, and frees it when returned', async () => {
    const daso = await loginAs(DEMO.dasoHealth);
    const d = await daso.post('/api/v1/assets/disposals').send({ assetId, conditionAssessment: 'Beyond economic repair' });
    expect(d.status).toBe(201);

    const sub = await submit(daso, d.body.id);
    expect(sub.status, JSON.stringify(sub.body)).toBeLessThan(300);

    expect((await db('assets.disposal').where({ id: d.body.id }).first()).state).toBe('in_approval');
    const asset = await db('assets.asset').where({ id: assetId }).first();
    expect(asset.lifecycle_status).toBe('held_for_disposal');
    expect(asset.updated_by).toBe(await userId(DEMO.dasoHealth));

    const withdraw = await daso.post(`/api/v1/workflow/documents/DSP/${d.body.id}/withdraw`).send({ kind: 'recall' });
    expect(withdraw.status, JSON.stringify(withdraw.body)).toBeLessThan(300);
    expect((await db('assets.asset').where({ id: assetId }).first()).lifecycle_status).toBe('active');
  });

  it('refuses a second disposal while a returned one can still be resubmitted', async () => {
    const daso = await loginAs(DEMO.dasoHealth);
    expect((await db('assets.disposal').where({ asset_id: assetId }).first()).state).toBe('returned');
    const again = await daso.post('/api/v1/assets/disposals').send({ assetId, conditionAssessment: 'Second try' });
    expect(again.status).toBe(409);
    expect(await db('assets.disposal').where({ asset_id: assetId }).count({ n: '*' }).first()).toEqual({ n: '1' });
  });

  // Impaired too: returning the disposal would set the asset to active and lose it.
  it.each(['in_transfer', 'impaired'])('refuses to submit when the asset is %s, and leaves its status alone', async (status) => {
    const busy = await newAsset(`Laptop ${status}`);
    const daso = await loginAs(DEMO.dasoHealth);
    const d = await daso.post('/api/v1/assets/disposals').send({ assetId: busy, conditionAssessment: 'Old' });
    expect(d.status).toBe(201);
    await db('assets.asset').where({ id: busy }).update({ lifecycle_status: status });

    const sub = await submit(daso, d.body.id);
    expect(sub.status).toBe(409);
    expect((await db('assets.asset').where({ id: busy }).first()).lifecycle_status).toBe(status);
    expect((await db('assets.disposal').where({ id: d.body.id }).first()).state).toBe('draft');
  });

  it('never posts a disposal or a loss against an asset that is already gone', async () => {
    const gone = await newAsset('Laptop already written off');
    const daso = await loginAs(DEMO.dasoHealth);
    const d = await daso.post('/api/v1/assets/disposals').send({ assetId: gone, conditionAssessment: 'Old' });
    expect(d.status).toBe(201);
    const ctx = await ctxFor(DEMO.amuo);
    const loss = await createLoss(db, ctx, { assetId: gone, incidentType: 'theft', incidentDate: '2026-11-01' });

    await db.transaction((trx) => postLoss(trx, loss.id, ctx));
    expect((await db('assets.asset').where({ id: gone }).first()).lifecycle_status).toBe('written_off');

    await expect(db.transaction((trx) => postDisposal(trx, d.body.id, undefined, ctx))).rejects.toThrow(/already written off/);
    await expect(db.transaction((trx) => postLoss(trx, loss.id, ctx))).rejects.toThrow(/already written off/);
    const ledger = await db('assets.asset_ledger').where({ asset_id: gone }).whereIn('event', ['disposal', 'written_off']);
    expect(ledger).toHaveLength(1);
    await expect(createLoss(db, ctx, { assetId: gone, incidentType: 'loss', incidentDate: '2026-11-02' })).rejects.toThrow(/already written off/);
  });

  it('refuses a second loss report while a returned one can still be resubmitted', async () => {
    const lost = await newAsset('Laptop reported lost');
    const ctx = await ctxFor(DEMO.amuo);
    const first = await createLoss(db, ctx, { assetId: lost, incidentType: 'loss', incidentDate: '2026-11-01' });
    await db('assets.loss').where({ id: first.id }).update({ state: 'returned' });
    await expect(createLoss(db, ctx, { assetId: lost, incidentType: 'loss', incidentDate: '2026-11-03' })).rejects.toThrow(/already exists/);
  });
});
