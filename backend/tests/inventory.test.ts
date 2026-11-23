import { describe, it, expect, beforeAll } from 'vitest';
import { loginAs, prepare, DEMO } from './helpers.js';
import type { Agent } from './helpers.js';

describe('1.1 Item Master', () => {
  let msk: Agent;
  let daso: Agent;
  let hamu: Agent;
  let categoryId: string;
  let itemId: string;

  beforeAll(async () => {
    await prepare();
    msk  = await loginAs(DEMO.msk);
    daso = await loginAs(DEMO.dasoHealth);
    hamu = await loginAs(DEMO.hamu);
  });

  // ── Categories ────────────────────────────────────────────────────────────

  it('MSK can create a category', async () => {
    const res = await msk.post('/api/v1/inventory/categories').send({ code: 'STAT', name: 'Stationery', description: 'Office stationery items' });
    expect(res.status).toBe(201);
    expect(res.body.code).toBe('STAT');
    categoryId = res.body.id;
  });

  it('duplicate category code returns 409', async () => {
    const res = await msk.post('/api/v1/inventory/categories').send({ code: 'STAT', name: 'Duplicate' });
    expect(res.status).toBe(409);
  });

  it('DASO cannot create a category — returns 403', async () => {
    const res = await daso.post('/api/v1/inventory/categories').send({ code: 'FUEL', name: 'Fuel' });
    expect(res.status).toBe(403);
  });

  it('DASO can view categories', async () => {
    const res = await daso.get('/api/v1/inventory/categories');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  // ── Items ─────────────────────────────────────────────────────────────────

  it('MSK can create an item', async () => {
    const res = await msk.post('/api/v1/inventory/items').send({ code: 'PEN', name: 'Pens', categoryId, unitOfMeasure: 'Pieces' });
    expect(res.status).toBe(201);
    expect(res.body.code).toBe('PEN');
    itemId = res.body.id;
  });

  it('duplicate item code returns 409', async () => {
    const res = await msk.post('/api/v1/inventory/items').send({ code: 'PEN', name: 'Duplicate', categoryId, unitOfMeasure: 'Pieces' });
    expect(res.status).toBe(409);
  });

  it('item with invalid category returns 404', async () => {
    const res = await msk.post('/api/v1/inventory/items').send({ code: 'PENCIL', name: 'Pencils', categoryId: '00000000-0000-0000-0000-000000000000', unitOfMeasure: 'Pieces' });
    expect(res.status).toBe(404);
  });

  // ── Variants ──────────────────────────────────────────────────────────────

  it('MSK can add a variant to an item', async () => {
    const res = await msk.post(`/api/v1/inventory/items/${itemId}/variants`).send({ code: 'PEN-BIC-BLUE', name: 'Bic Cristal Blue 1.0mm', make: 'Bic', reorderLevel: 100 });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe('Bic Cristal Blue 1.0mm');
  });

  it('can add a second variant to the same item', async () => {
    const res = await msk.post(`/api/v1/inventory/items/${itemId}/variants`).send({ code: 'PEN-BIC-RED', name: 'Bic Cristal Red 1.0mm', make: 'Bic', reorderLevel: 100 });
    expect(res.status).toBe(201);
  });

  it('capitalisation flag without threshold returns 409', async () => {
    const res = await msk.post(`/api/v1/inventory/items/${itemId}/variants`).send({ code: 'BAD-CAP', name: 'Bad cap flag', capitalisationFlag: true });
    expect(res.status).toBe(409);
  });

  it('variant with an unknown asset class returns 409', async () => {
    const res = await msk.post(`/api/v1/inventory/items/${itemId}/variants`).send({
      code: 'BAD-CLASS', name: 'Bad class', capitalisationFlag: true, capitalisationThreshold: 50000, assetClassCode: 'NOPE',
    });
    expect(res.status).toBe(409);
  });

  it('capitalisation variant with threshold is created', async () => {
    const cat  = await msk.post('/api/v1/inventory/categories').send({ code: 'ICT-C', name: 'IT Consumables' });
    const item = await msk.post('/api/v1/inventory/items').send({ code: 'LAPTOP', name: 'Laptop', categoryId: cat.body.id, unitOfMeasure: 'Pieces' });
    const res  = await msk.post(`/api/v1/inventory/items/${item.body.id}/variants`).send({
      code: 'LAPTOP-HP-840', name: 'HP EliteBook 840 G9', make: 'HP',
      capitalisationFlag: true, capitalisationThreshold: 85000, assetClassCode: 'ICT',
    });
    expect(res.status).toBe(201);
    expect(res.body.capitalisation_flag).toBe(true);
    expect(Number(res.body.capitalisation_threshold)).toBe(85000);
  });

  it('item detail includes all variants', async () => {
    const res = await msk.get(`/api/v1/inventory/items/${itemId}`);
    expect(res.status).toBe(200);
    expect(res.body.variants.length).toBeGreaterThanOrEqual(2);
  });

  // ── Stores ────────────────────────────────────────────────────────────────

  it('HAMU can create a store', async () => {
    const res = await hamu.post('/api/v1/inventory/stores').send({ code: 'MAINSTORE', name: 'Main County Store', storeType: 'main' });
    expect([201, 409]).toContain(res.status); // 409 = already seeded
  });

  it('MSK cannot create a store — returns 403', async () => {
    const res = await msk.post('/api/v1/inventory/stores').send({ code: 'NEWSTORE', name: 'New Store', storeType: 'departmental' });
    expect(res.status).toBe(403);
  });
});
