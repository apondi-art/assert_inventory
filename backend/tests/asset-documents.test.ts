import { describe, it, expect, beforeAll } from 'vitest';
import { db, deptId, loginAs, DEMO, prepare, ctxFor } from './helpers.js';
import { postRegistration } from '../src/modules/assets/assets.service.js';
import { registerAssetHandlers } from '../src/modules/assets/handlers.js';

// 1x1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

describe('asset documents', () => {
  let healthId: string;
  beforeAll(async () => { registerAssetHandlers(); await prepare(); healthId = await deptId('HEALTH'); });

  it('lists the documents each class expects, plus other supporting documents', async () => {
    const agent = await loginAs(DEMO.dasoHealth);
    const r = await agent.get('/api/v1/assets/class-fields');
    expect(r.body.LAND.documents.map((d: any) => d.docType)).toEqual(['title_deed', 'survey_plan', 'supporting']);
    expect(r.body.MV.documents.map((d: any) => d.docType)).toEqual(['log_book', 'supporting']);
    expect(r.body.ICT.documents.map((d: any) => d.docType)).toEqual(['supporting']);
  });

  it('lets a department asset officer attach a log book to their registration, and it follows the asset', async () => {
    const agent = await loginAs(DEMO.dasoHealth);
    const reg = await agent.post('/api/v1/assets/registrations').send({
      docType: 'REG', ownerUnitId: healthId, classCode: 'MV', description: 'Ambulance KDD 777Z', acquisitionCost: '6500000.00',
      attrs: { registration_no: 'KDD 777Z' },
    });
    expect(reg.status).toBe(201);

    const up = await agent.post('/api/v1/files').attach('file', PNG, 'logbook.png');
    expect(up.status).toBe(201);
    const att = await agent.post('/api/v1/attachments').set('Idempotency-Key', 'doc-1').send({ ownerType: 'registration', ownerId: reg.body.id, docType: 'log_book', fileId: up.body.id });
    expect(att.status).toBe(201);

    const list = await agent.get('/api/v1/attachments').query({ ownerType: 'registration', ownerId: reg.body.id });
    expect(list.status).toBe(200);
    expect(list.body.map((a: any) => a.doc_type)).toEqual(['log_book']);

    const ctx = await ctxFor(DEMO.amuo);
    const row = await db('assets.registration').where({ id: reg.body.id }).first();
    const assetId = await db.transaction((trx) => postRegistration(trx, { ...row, state: 'approved' }, ctx));
    const onAsset = await db('platform.attachment').where({ owner_type: 'asset', owner_id: assetId });
    expect(onAsset.map((a) => [a.doc_type, a.file_id])).toEqual([['log_book', up.body.id]]);

    const viewer = await agent.get('/api/v1/attachments').query({ ownerType: 'asset', ownerId: assetId });
    expect(viewer.status).toBe(200);
    expect(viewer.body).toHaveLength(1);
  });
});
