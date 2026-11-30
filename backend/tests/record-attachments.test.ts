import { describe, it, expect, beforeAll } from 'vitest';
import { db, deptId, loginAs, DEMO, prepare, ctxFor } from './helpers.js';
import type { Agent } from './helpers.js';
import { postRegistration } from '../src/modules/assets/assets.service.js';
import { registerAssetHandlers } from '../src/modules/assets/handlers.js';
import { registerRecordAttachmentOwners, RECORD_OWNER_TYPES } from '../src/modules/files/record-owners.js';
import { attachmentOwnerOf } from '../src/modules/files/files.service.js';

// 1x1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

let key = 0;
async function attach(agent: Agent, ownerType: string, ownerId: string) {
  const up = await agent.post('/api/v1/files').attach('file', PNG, 'photo.png');
  expect(up.status).toBe(201);
  return agent.post('/api/v1/attachments').set('Idempotency-Key', `rec-att-${++key}`).send({ ownerType, ownerId, docType: 'supporting', fileId: up.body.id });
}

describe('supporting documents on forms across the system (#34)', () => {
  let health: Agent;
  let water: Agent;
  let assetId: string;

  beforeAll(async () => {
    registerAssetHandlers();
    registerRecordAttachmentOwners();
    await prepare();
    health = await loginAs(DEMO.dasoHealth);
    water = await loginAs(DEMO.dasoWater);
    const healthId = await deptId('HEALTH');
    const reg = await health.post('/api/v1/assets/registrations').send({
      docType: 'REG', ownerUnitId: healthId, classCode: 'ICT', description: 'Ward laptop for attachments', acquisitionCost: '90000.00',
    });
    const row = await db('assets.registration').where({ id: reg.body.id }).first();
    assetId = await db.transaction(async (trx) => postRegistration(trx, { ...row, state: 'approved' }, await ctxFor(DEMO.amuo)));
  });

  it('takes inspection photos on a physical verification, visible to the asset\'s department only', async () => {
    const v = await health.post('/api/v1/tagging/verifications').send({ assetId, result: 'fault_reported', faultDescription: 'Cracked screen' });
    expect(v.status).toBe(201);
    expect((await attach(health, 'tagging.verification', v.body.id)).status).toBe(201);
    const list = await health.get('/api/v1/attachments').query({ ownerType: 'tagging.verification', ownerId: v.body.id });
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    expect((await water.get('/api/v1/attachments').query({ ownerType: 'tagging.verification', ownerId: v.body.id })).status).toBe(403);
    expect((await attach(water, 'tagging.verification', v.body.id)).status).toBe(403);
  });

  it('takes documents on a disposal while it is a draft, not once it has gone for approval', async () => {
    const d = await health.post('/api/v1/assets/disposals').send({ assetId, conditionAssessment: 'Beyond economic repair' });
    expect(d.status).toBe(201);
    expect((await attach(health, 'assets.disposal', d.body.id)).status).toBe(201);
    await db('assets.disposal').where({ id: d.body.id }).update({ state: 'in_approval' });
    expect((await attach(health, 'assets.disposal', d.body.id)).status).toBe(403);
    // still readable by the department
    expect((await health.get('/api/v1/attachments').query({ ownerType: 'assets.disposal', ownerId: d.body.id })).body).toHaveLength(1);
  });

  it('refuses documents for a record that does not exist, and for people without the register permission', async () => {
    const facc = await loginAs(DEMO.facc);
    const missing = '00000000-0000-4000-8000-000000000000';
    expect((await attach(facc, 'finance.bank_account', missing)).status).toBe(403);
    const acct = await facc.post('/api/v1/finance/bank-accounts').send({ accountName: 'Health collections', bankName: 'KCB', accountNo: '1100223344' });
    expect(acct.status).toBe(201);
    expect((await attach(facc, 'finance.bank_account', acct.body.id)).status).toBe(201);
    expect((await facc.get('/api/v1/attachments').query({ ownerType: 'finance.bank_account', ownerId: acct.body.id })).body).toHaveLength(1);
    expect((await attach(health, 'finance.bank_account', acct.body.id)).status).toBe(403);
  });

  it('takes documents on a project cost (WCO) while it is a draft, and shows them to its approvers', async () => {
    const uid = (await ctxFor(DEMO.dasoHealth)).user.id;
    const [project] = await db('projects.wip_project').insert({
      state: 'active', name: 'Dispensary extension', project_type: 'building', owner_unit_id: await deptId('HEALTH'), created_by: uid,
    }).returning('id');
    const [cost] = await db('projects.wip_cost').insert({ project_id: project.id, amount: '250000.00', description: 'IPC 1', created_by: uid }).returning('id');
    expect((await attach(health, 'projects.wip_cost', cost.id)).status).toBe(201);
    await db('projects.wip_cost').where({ id: cost.id }).update({ state: 'returned' });
    expect((await attach(health, 'projects.wip_cost', cost.id)).status).toBe(201);
    await db('projects.wip_cost').where({ id: cost.id }).update({ state: 'in_approval' });
    expect((await attach(health, 'projects.wip_cost', cost.id)).status).toBe(403);
    const approver = await loginAs(DEMO.facc);
    expect((await approver.get('/api/v1/attachments').query({ ownerType: 'projects.wip_cost', ownerId: cost.id })).body).toHaveLength(2);
    expect(attachmentOwnerOf('WCO')).toBe('projects.wip_cost');
  });

  it('closes loss reports and owner changes to new documents once they go for approval', async () => {
    const loss = await health.post('/api/v1/assets/losses').send({ assetId, incidentType: 'damage', incidentDate: '2026-11-20' });
    expect(loss.status).toBe(201);
    const own = await health.post('/api/v1/assets/owner-changes').send({ assetId, toUnitId: await deptId('WATER'), reason: 'Moved ward' });
    expect(own.status).toBe(201);
    for (const [table, id] of [['assets.loss', loss.body.id], ['assets.owner_change', own.body.id]]) {
      expect((await attach(health, table, id)).status, table).toBe(201);
      await db(table).where({ id }).update({ state: 'submitted' });
      expect((await attach(health, table, id)).status, table).toBe(403);
    }
  });

  it('lets valuers document a class revaluation (no single asset), only while it is a draft, and hides it from others', async () => {
    const valuer = await loginAs(DEMO.val);
    const [rev] = await db('valuation.revaluation').insert({
      doc_type: 'RVL', state: 'draft', class_code: 'LAND', valuation_date: '2026-11-01', created_by: (await ctxFor(DEMO.val)).user.id,
    }).returning('id');
    expect((await attach(valuer, 'valuation.revaluation', rev.id)).status).toBe(201);
    expect((await valuer.get('/api/v1/attachments').query({ ownerType: 'valuation.revaluation', ownerId: rev.id })).body).toHaveLength(1);
    const outsider = await loginAs(DEMO.ict);
    expect((await outsider.get('/api/v1/attachments').query({ ownerType: 'valuation.revaluation', ownerId: rev.id })).status).toBe(403);
    await db('valuation.revaluation').where({ id: rev.id }).update({ state: 'in_approval' });
    expect((await attach(valuer, 'valuation.revaluation', rev.id)).status).toBe(403);
  });

  it('lets the legal register document a lease of unregistered land, and a court case', async () => {
    const legal = await loginAs(DEMO.facc);
    const [lease] = await db('assets.lease').insert({ lease_type: 'in', start_date: '2026-01-01', description: 'Plot for a market, not yet registered' }).returning('id');
    expect((await attach(legal, 'assets.lease', lease.id)).status).toBe(201);
    expect((await health.get('/api/v1/attachments').query({ ownerType: 'assets.lease', ownerId: lease.id })).body).toHaveLength(1);
    expect((await loginAs(DEMO.ict).then((a) => a.get('/api/v1/attachments').query({ ownerType: 'assets.lease', ownerId: lease.id }))).status).toBe(403);

    const [cas] = await db('legal.litigation').insert({ case_ref: 'HCC 12/2026', description: 'Boundary dispute', plaintiff: 'A. Resident', claim_amount: '0' }).returning('id');
    expect((await attach(legal, 'legal.litigation', cas.id)).status).toBe(201);
    expect((await attach(health, 'legal.litigation', cas.id)).status).toBe(403);
    expect((await health.get('/api/v1/attachments').query({ ownerType: 'legal.litigation', ownerId: cas.id })).body).toHaveLength(1);
  });

  it('covers the forms reviewed, and tells the approval screen where each document type keeps its files', () => {
    expect(RECORD_OWNER_TYPES).toEqual(expect.arrayContaining([
      'tagging.verification', 'assets.maintenance_log', 'assets.signout', 'assets.disposal', 'assets.loss', 'assets.owner_change',
      'valuation.revaluation', 'assets.lease', 'inventory.stocktake', 'inventory.store_transfer', 'projects.wip_project', 'projects.wip_cost',
      'legal.litigation', 'legal.guarantee', 'legal.stock_loss', 'finance.imprest', 'finance.payable', 'finance.bank_account',
    ]));
    expect(attachmentOwnerOf('DSP')).toBe('assets.disposal');
    expect(attachmentOwnerOf('GRN')).toBe('inventory.grn');
    expect(attachmentOwnerOf('DEP')).toBeNull();
  });
});
