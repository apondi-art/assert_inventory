import { describe, it, expect, beforeAll } from 'vitest';
import { db, deptId, loginAs, stepUp, DEMO, prepare, ctxFor } from './helpers.js';
import { postRegistration } from '../src/modules/assets/assets.service.js';
import { registerAssetHandlers } from '../src/modules/assets/handlers.js';
import { registerValuationHandlers } from '../src/modules/valuation/handlers.js';

describe('revaluing a piece of land', () => {
  let healthId: string;
  beforeAll(async () => { registerAssetHandlers(); registerValuationHandlers(); await prepare(); healthId = await deptId('HEALTH'); });

  it('valuer drafts and submits, AMU reviews, Head of AMU posts; the asset takes the new value', async () => {
    const ctx = await ctxFor(DEMO.amuo);
    const [reg] = await db('assets.registration').insert({ doc_type: 'REG', state: 'approved', owner_unit_id: healthId, class_code: 'LAND', description: 'Revaluation test plot', acquisition_cost: '2000000.00', attrs: JSON.stringify({ title_no: 'T/1', ownership_document: 'Title deed' }), created_by: ctx.user.id }).returning('*');
    const assetId = await db.transaction((trx) => postRegistration(trx, reg, ctx));

    const val = await loginAs(DEMO.val);
    const created = await val.post('/api/v1/valuation/revaluations').send({
      docType: 'RVL', assetId, valuationDate: '2026-11-20', valuerName: 'Samuel Ouma', valuationBasis: 'Zonal map',
      lines: [{ assetId, newValue: '3500000.00' }],
    });
    expect(created.status).toBe(201);

    const listed = (await val.get('/api/v1/valuation/revaluations')).body.find((r: any) => r.id === created.body.id);
    expect(listed).toMatchObject({ asset_description: 'Revaluation test plot', current_nbv: '2000000.00', new_value: '3500000.00', state: 'draft' });
    expect(listed.asset_no).toMatch(/^KSM-LAND-/);

    expect((await val.post(`/api/v1/workflow/documents/RVL/${created.body.id}/submit`).set('Idempotency-Key', 'rvl-sub').send({})).status).toBeLessThan(300);
    const afterSubmit = (await val.get('/api/v1/valuation/revaluations')).body.find((r: any) => r.id === created.body.id);
    expect(afterSubmit.state).toBe('in_approval');
    expect(afterSubmit.workflow_instance_id).toBeTruthy();
    const instanceId = afterSubmit.workflow_instance_id;

    const inst = (await val.get(`/api/v1/workflow/instances/${instanceId}`)).body;
    expect(JSON.stringify(inst)).toContain('3,500,000.00'); // the approver sees the proposed value

    for (const who of [DEMO.amuo, DEMO.hamu]) {
      const agent = await loginAs(who);
      await stepUp(agent);
      const r = await agent.post(`/api/v1/workflow/instances/${instanceId}/act`).set('Idempotency-Key', `rvl-${who}`).send({ action: 'approve' });
      expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
    }

    const asset = await db('assets.asset').where({ id: assetId }).first();
    expect(asset.nbv).toBe('3500000.00');
    expect(asset.acquisition_cost).toBe('3500000.00');
    const ledger = await db('assets.asset_ledger').where({ asset_id: assetId, event: 'revaluation' }).first();
    expect(ledger).toMatchObject({ debit: '1500000.00', opening_nbv: '2000000.00', closing_nbv: '3500000.00' });
    expect((await db('valuation.revaluation').where({ id: created.body.id }).first()).state).toBe('posted');

    const history = (await (await loginAs(DEMO.hamu)).get(`/api/v1/assets/assets/${assetId}/history`)).body.map((e: any) => e.title);
    expect(history).toEqual(expect.arrayContaining(['Submitted for approval', 'Approved — AMU Officer review', 'Approved — Head of AMU posting', 'Revalued']));
  });
});
