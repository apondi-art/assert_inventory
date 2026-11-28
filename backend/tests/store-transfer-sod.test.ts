import { describe, it, expect, beforeAll } from 'vitest';
import { ctxFor, db, deptId, DEMO, loginAs, prepare } from './helpers.js';
import * as inv from '../src/modules/inventory/inventory.service.js';

describe('store transfers: storekeepers can raise them, and someone else posts (#44)', () => {
  let variantId: string;
  let fromId: string;
  let toId: string;

  beforeAll(async () => {
    await prepare();
    const ctx = await ctxFor(DEMO.msk);
    const uid = ctx.user.id;
    const cat = await inv.createCategory(db, { code: 'SOD-CAT', name: 'SoD test' }, uid);
    const item = await inv.createItem(db, { code: 'SOD-ITEM', name: 'Paper', categoryId: cat.id, unitOfMeasure: 'Reams' }, uid);
    variantId = (await inv.createVariant(db, { itemId: item.id, code: 'SOD-A4', name: 'A4 80gsm' }, uid)).id;
    const health = await deptId('HEALTH');
    fromId = (await inv.createStore(db, { code: 'SOD-FROM', name: 'From store', storeType: 'departmental', departmentId: health }, uid)).id;
    toId = (await inv.createStore(db, { code: 'SOD-TO', name: 'To store', storeType: 'departmental', departmentId: health }, uid)).id;
    const grn = await inv.createGrn(db, { storeId: fromId, supplierName: 'Acme', receivedOn: '2026-11-20' }, uid);
    await inv.addGrnLine(db, grn.id, { variantId, quantity: 50, unitCost: 600 });
    await db.transaction((trx) => inv.postGrn(trx, grn.id, ctx));
  });

  it('lets the main storekeeper raise a transfer and add items, refuses to let them post it, and lets HAMU post it', async () => {
    const msk = await loginAs(DEMO.msk);
    const t = await msk.post('/api/v1/inventory/transfers').send({ fromStoreId: fromId, toStoreId: toId, reason: 'Top-up' });
    expect(t.status).toBe(201);
    expect((await msk.post(`/api/v1/inventory/transfers/${t.body.id}/lines`).send({ variantId, quantity: 10 })).status).toBe(201);

    const own = await msk.post(`/api/v1/inventory/transfers/${t.body.id}/post`).send({});
    expect(own.status).toBe(403);
    expect(JSON.stringify(own.body)).toMatch(/another storekeeper must post it/);
    expect((await db('inventory.store_transfer').where({ id: t.body.id }).first()).state).toBe('draft');

    const hamu = await loginAs(DEMO.hamu);
    const posted = await hamu.post(`/api/v1/inventory/transfers/${t.body.id}/post`).send({});
    expect(posted.status, JSON.stringify(posted.body)).toBeLessThan(300);
    expect((await db('inventory.store_transfer').where({ id: t.body.id }).first()).state).toBe('posted');
  });

  it('refuses to post a transfer with no recorded creator', async () => {
    const msk = await loginAs(DEMO.msk);
    const t = await msk.post('/api/v1/inventory/transfers').send({ fromStoreId: fromId, toStoreId: toId, reason: 'Orphan' });
    expect(t.status).toBe(201);
    expect((await msk.post(`/api/v1/inventory/transfers/${t.body.id}/lines`).send({ variantId, quantity: 1 })).status).toBe(201);
    await db('inventory.store_transfer').where({ id: t.body.id }).update({ created_by: null });

    const hamu = await loginAs(DEMO.hamu);
    const res = await hamu.post(`/api/v1/inventory/transfers/${t.body.id}/post`).send({});
    expect(res.status).toBe(403);
    expect(JSON.stringify(res.body)).toMatch(/no recorded creator/);
    expect((await db('inventory.store_transfer').where({ id: t.body.id }).first()).state).toBe('draft');
  });
});
