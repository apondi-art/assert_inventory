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

  it("keeps another department's documents hidden: 403/404 on list, download, attach and void", async () => {
    const health = await loginAs(DEMO.dasoHealth);
    const water = await loginAs(DEMO.dasoWater);
    const reg = await health.post('/api/v1/assets/registrations').send({
      docType: 'REG', ownerUnitId: healthId, classCode: 'LAND', description: 'Health plot off-scope for Water',
      acquisitionCost: '2000000.00', attrs: { title_no: 'LR/9', ownership_document: 'Title deed' },
    });
    expect(reg.status).toBe(201);

    const up = await health.post('/api/v1/files').attach('file', PNG, 'title.png');
    expect(up.status).toBe(201);
    const att = await health.post('/api/v1/attachments').set('Idempotency-Key', 'doc-scope-1').send({ ownerType: 'registration', ownerId: reg.body.id, docType: 'title_deed', fileId: up.body.id });
    expect(att.status).toBe(201);

    // Water's officer sees neither the list nor the file, and can change nothing.
    expect((await water.get('/api/v1/attachments').query({ ownerType: 'registration', ownerId: reg.body.id })).status).toBe(403);
    expect((await water.get(`/api/v1/files/${up.body.id}/download`)).status).toBe(404);
    const own = await water.post('/api/v1/files').attach('file', PNG, 'water.png');
    expect(own.status).toBe(201);
    expect((await water.post('/api/v1/attachments').set('Idempotency-Key', 'doc-scope-2').send({ ownerType: 'registration', ownerId: reg.body.id, docType: 'title_deed', fileId: own.body.id })).status).toBe(403);
    expect((await water.post(`/api/v1/attachments/${att.body.id}/void`).send({ reason: 'scope probe' })).status).toBe(403);

    // Post the registration; the asset and its documents stay hidden from Water.
    const ctx = await ctxFor(DEMO.amuo);
    const row = await db('assets.registration').where({ id: reg.body.id }).first();
    const assetId = await db.transaction((trx) => postRegistration(trx, { ...row, state: 'approved' }, ctx));
    await db('assets.registration').where({ id: reg.body.id }).update({ state: 'posted' }); // what the workflow engine mirrors on posting
    expect((await water.get(`/api/v1/assets/assets/${assetId}`)).status).toBe(404);
    expect((await water.get('/api/v1/attachments').query({ ownerType: 'asset', ownerId: assetId })).status).toBe(403);

    // The copy is on the audit trail.
    const audits = await db('audit.audit_event').where({ object_type: 'asset', object_id: assetId });
    const copy = audits.find((e: any) => {
      const after = typeof e.after === 'string' ? JSON.parse(e.after) : e.after;
      return Array.isArray(after?.copiedAttachments) && after.copiedAttachments.length === 1;
    });
    expect(copy).toBeTruthy();

    // Attaching to the posted registration is closed, even for its owner.
    const late = await health.post('/api/v1/files').attach('file', PNG, 'late.png');
    expect((await health.post('/api/v1/attachments').set('Idempotency-Key', 'doc-scope-3').send({ ownerType: 'registration', ownerId: reg.body.id, docType: 'supporting', fileId: late.body.id })).status).toBe(403);

    // On the posted asset the owner may add supporting documents, but not swap the title deed.
    const supp = await health.post('/api/v1/files').attach('file', PNG, 'photo.png');
    expect((await health.post('/api/v1/attachments').set('Idempotency-Key', 'doc-scope-4').send({ ownerType: 'asset', ownerId: assetId, docType: 'supporting', fileId: supp.body.id })).status).toBe(201);
    const swap = await health.post('/api/v1/files').attach('file', PNG, 'title-v2.png');
    expect((await health.post('/api/v1/attachments').set('Idempotency-Key', 'doc-scope-5').send({ ownerType: 'asset', ownerId: assetId, docType: 'title_deed', fileId: swap.body.id })).status).toBe(403);
  });
});
