import { describe, it, expect, beforeAll } from 'vitest';
import { ctxFor, db, deptId, DEMO, prepare } from './helpers.js';
import * as inv from '../src/modules/inventory/inventory.service.js';
import type { Ctx } from '../src/platform/context.js';

describe('inventory: posting a GRN capitalises units into draft asset registrations', () => {
  let ctx: Ctx;
  let healthId: string;

  beforeAll(async () => {
    await prepare();
    ctx = await ctxFor(DEMO.msk);
    healthId = await deptId('HEALTH');
  });

  it('creates one draft REG per unit, at the line unit cost, linked from the GRN line', async () => {
    const uid = ctx.user.id;
    const cat = await inv.createCategory(db, { code: 'CAPT-CAT', name: 'Cap test' }, uid);
    const item = await inv.createItem(db, { code: 'CAPT-ITEM', name: 'Laptop', categoryId: cat.id, unitOfMeasure: 'Pieces' }, uid);
    const capVariant = await inv.createVariant(db, {
      itemId: item.id, code: 'CAPT-LAPTOP', name: 'HP EliteBook 840',
      capitalisationFlag: true, capitalisationThreshold: 50000, assetClassCode: 'ICT',
    }, uid);
    const cheapVariant = await inv.createVariant(db, {
      itemId: item.id, code: 'CAPT-MOUSE', name: 'Mouse',
      capitalisationFlag: true, capitalisationThreshold: 50000, assetClassCode: 'ICT',
    }, uid);
    const store = await inv.createStore(db, { code: 'CAPT-ST', name: 'Health store', storeType: 'departmental', departmentId: healthId }, uid);
    const grn = await inv.createGrn(db, { storeId: store.id, supplierName: 'Acme', receivedOn: '2026-11-20' }, uid);
    await inv.addGrnLine(db, grn.id, { variantId: capVariant.id, quantity: 3, unitCost: 95000.5 }, uid);
    await inv.addGrnLine(db, grn.id, { variantId: cheapVariant.id, quantity: 10, unitCost: 1500 }, uid);

    await db.transaction((trx) => inv.postGrn(trx, grn.id, ctx));

    const capLine = await db('inventory.grn_line').where({ grn_id: grn.id, variant_id: capVariant.id }).first();
    const cheapLine = await db('inventory.grn_line').where({ grn_id: grn.id, variant_id: cheapVariant.id }).first();

    const regs = await db('assets.registration')
      .whereRaw("attrs->'source'->>'grn_id' = ?", [grn.id])
      .orderByRaw("(attrs->'source'->>'unit_index')::int");

    expect(regs).toHaveLength(3);
    regs.forEach((r, i) => {
      expect(r.doc_type).toBe('REG');
      expect(r.state).toBe('draft');
      expect(r.class_code).toBe('ICT');
      expect(r.owner_unit_id).toBe(healthId);
      expect(r.acquisition_cost).toBe('95000.50');
      expect(r.attrs.source).toMatchObject({ module: 'inventory', grn_line_id: capLine.id, unit_index: i + 1, of: 3 });
    });
    expect(capLine.asset_reg_id).toBe(regs[0].id);
    expect(cheapLine.asset_reg_id).toBeNull();
  });
});
