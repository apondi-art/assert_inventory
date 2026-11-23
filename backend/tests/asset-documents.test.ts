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

  it('lets a department asset officer attach a document to their registration, and it follows the asset', async () => {
    const agent = await loginAs(DEMO.dasoHealth);
    const reg = await agent.post('/api/v1/assets/registrations').send({
      docType: 'REG', ownerUnitId: healthId, classCode: 'PM', description: 'Generator KDD 777Z', acquisitionCost: '6500000.00',
    });
    expect(reg.status).toBe(201);

    const up = await agent.post('/api/v1/files').attach('file', PNG, 'logbook.png');
    expect(up.status).toBe(201);
    const att = await agent.post('/api/v1/attachments').set('Idempotency-Key', 'doc-1').send({ ownerType: 'registration', ownerId: reg.body.id, docType: 'supporting', fileId: up.body.id });
    expect(att.status).toBe(201);

    const list = await agent.get('/api/v1/attachments').query({ ownerType: 'registration', ownerId: reg.body.id });
    expect(list.status).toBe(200);
    expect(list.body.map((a: any) => a.doc_type)).toEqual(['supporting']);

    const ctx = await ctxFor(DEMO.amuo);
    const row = await db('assets.registration').where({ id: reg.body.id }).first();
    const assetId = await db.transaction((trx) => postRegistration(trx, { ...row, state: 'approved' }, ctx));
    const onAsset = await db('platform.attachment').where({ owner_type: 'asset', owner_id: assetId });
    expect(onAsset.map((a) => [a.doc_type, a.file_id])).toEqual([['supporting', up.body.id]]);

    const viewer = await agent.get('/api/v1/attachments').query({ ownerType: 'asset', ownerId: assetId });
    expect(viewer.status).toBe(200);
    expect(viewer.body).toHaveLength(1);
  });

  it("keeps one department's documents from another department's officers", async () => {
    const health = await loginAs(DEMO.dasoHealth);
    const water = await loginAs(DEMO.dasoWater);
    const reg = await health.post('/api/v1/assets/registrations').send({
      docType: 'REG', ownerUnitId: healthId, classCode: 'PM', description: 'Scoped document plant', acquisitionCost: '5000000.00',
    });
    expect(reg.status).toBe(201);
    const up = await health.post('/api/v1/files').attach('file', PNG, 'logbook.png');
    const att = await health.post('/api/v1/attachments').set('Idempotency-Key', 'scope-1').send({ ownerType: 'registration', ownerId: reg.body.id, docType: 'supporting', fileId: up.body.id });
    expect(att.status).toBe(201);

    // another department: no list, no download, no attach, no void
    expect((await water.get('/api/v1/attachments').query({ ownerType: 'registration', ownerId: reg.body.id })).status).toBe(403);
    expect((await water.get(`/api/v1/files/${up.body.id}/download`)).status).toBe(404);
    const up2 = await water.post('/api/v1/files').attach('file', PNG, 'other.png');
    expect((await water.post('/api/v1/attachments').set('Idempotency-Key', 'scope-2').send({ ownerType: 'registration', ownerId: reg.body.id, docType: 'supporting', fileId: up2.body.id })).status).toBe(403);
    expect((await water.post(`/api/v1/attachments/${att.body.id}/void`).send({ reason: 'not theirs to void' })).status).toBe(403);

    // post it: only the registration's own department sees the asset's documents; a department officer cannot change them
    const ctx = await ctxFor(DEMO.amuo);
    const row = await db('assets.registration').where({ id: reg.body.id }).first();
    const assetId = await db.transaction((trx) => postRegistration(trx, { ...row, state: 'approved' }, ctx));
    await db('assets.registration').where({ id: reg.body.id }).update({ state: 'posted', asset_id: assetId });
    expect((await water.get('/api/v1/attachments').query({ ownerType: 'asset', ownerId: assetId })).status).toBe(403);
    expect((await health.get('/api/v1/attachments').query({ ownerType: 'asset', ownerId: assetId })).status).toBe(200);
    expect((await health.get(`/api/v1/assets/assets/${assetId}`)).body.can_attach_documents).toBe(false);
    const up3 = await health.post('/api/v1/files').attach('file', PNG, 'newer.png');
    expect((await health.post('/api/v1/attachments').set('Idempotency-Key', 'scope-3').send({ ownerType: 'asset', ownerId: assetId, docType: 'supporting', fileId: up3.body.id })).status).toBe(403);
    // and a registration that has been posted takes no more documents
    expect((await health.post('/api/v1/attachments').set('Idempotency-Key', 'scope-4').send({ ownerType: 'registration', ownerId: reg.body.id, docType: 'supporting', fileId: up3.body.id })).status).toBe(403);

    // county-wide AMU can
    const amuo = await loginAs(DEMO.amuo);
    expect((await amuo.get(`/api/v1/assets/assets/${assetId}`)).body.can_attach_documents).toBe(true);
    const up4 = await amuo.post('/api/v1/files').attach('file', PNG, 'amu.png');
    expect((await amuo.post('/api/v1/attachments').set('Idempotency-Key', 'scope-5').send({ ownerType: 'asset', ownerId: assetId, docType: 'supporting', fileId: up4.body.id })).status).toBe(201);

    // the copy onto the asset is in the audit trail
    const audited = await db('audit.audit_event').where({ object_type: 'attachment', action: 'create' }).whereRaw("after->>'ownerId' = ?", [assetId]);
    expect(audited.length).toBeGreaterThanOrEqual(1);
  });
});
