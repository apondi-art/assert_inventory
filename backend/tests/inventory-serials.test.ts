import { describe, it, expect, beforeAll } from 'vitest';
import { ctxFor, db, deptId, DEMO, loginAs, prepare } from './helpers.js';
import type { Agent } from './helpers.js';
import * as inv from '../src/modules/inventory/inventory.service.js';
import { cleanSerials, listSerials } from '../src/modules/inventory/serials.js';
import { registerInventoryHandlers } from '../src/modules/inventory/inventory.handlers.js';
import type { Ctx } from '../src/platform/context.js';

describe('inventory: serial numbers for stock items', () => {
  let ctx: Ctx;
  let uid: string;
  let msk: Agent;
  let healthId: string;
  let tracked: { id: string };
  let plain: { id: string };
  let capTracked: { id: string };
  let storeA: { id: string };
  let storeB: { id: string };

  beforeAll(async () => {
    registerInventoryHandlers();
    await prepare();
    ctx = await ctxFor(DEMO.msk);
    uid = ctx.user.id;
    msk = await loginAs(DEMO.msk);
    healthId = await deptId('HEALTH');
    const cat = await inv.createCategory(db, { code: 'SER-CAT', name: 'Serial test' }, uid);
    const item = await inv.createItem(db, { code: 'SER-ITEM', name: 'Phone', categoryId: cat.id, unitOfMeasure: 'Pieces' }, uid);
    tracked = await inv.createVariant(db, { itemId: item.id, code: 'SER-PHONE', name: 'Nokia 105', serialTracked: true }, uid);
    plain = await inv.createVariant(db, { itemId: item.id, code: 'SER-CASE', name: 'Phone case' }, uid);
    capTracked = await inv.createVariant(db, {
      itemId: item.id, code: 'SER-LAPTOP', name: 'Dell Latitude', serialTracked: true,
      capitalisationFlag: true, capitalisationThreshold: 50000, assetClassCode: 'ICT',
    }, uid);
    storeA = await inv.createStore(db, { code: 'SER-A', name: 'Serial store A', storeType: 'departmental', departmentId: healthId }, uid);
    storeB = await inv.createStore(db, { code: 'SER-B', name: 'Serial store B', storeType: 'departmental', departmentId: healthId }, uid);
  });

  it('cleans serial lists and refuses repeats, ignoring case', () => {
    expect(cleanSerials([' A1 ', '', 'b2'])).toEqual(['A1', 'b2']);
    expect(() => cleanSerials(['abc', 'ABC'])).toThrow(/more than once/);
  });

  it('accepts a partial list on a draft line but not more serials than units, or serials for an untracked item', async () => {
    const grn = await inv.createGrn(db, { storeId: storeA.id, supplierName: 'Acme', receivedOn: '2026-11-20' }, uid);
    const line = await inv.addGrnLine(db, grn.id, { variantId: tracked.id, quantity: 3, unitCost: 2500, serialNos: ['SN-1'] });
    expect(line.serial_nos).toEqual(['SN-1']);
    await expect(inv.updateGrnLine(db, line.id, { serialNos: ['SN-1', 'SN-2', 'SN-3', 'SN-4'] })).rejects.toThrow(/4 serial numbers given for 3 units/);
    await expect(inv.addGrnLine(db, grn.id, { variantId: plain.id, quantity: 2, unitCost: 100, serialNos: ['X'] })).rejects.toThrow(/not tracked/);
    await expect(inv.updateGrnLine(db, line.id, { quantity: 2.5 })).rejects.toThrow(/whole number/);
  });

  it('will not submit or post a GRN until every unit has a serial', async () => {
    const grn = await inv.createGrn(db, { storeId: storeA.id, supplierName: 'Acme', receivedOn: '2026-11-20' }, uid);
    await inv.addGrnLine(db, grn.id, { variantId: tracked.id, quantity: 2, unitCost: 2500, serialNos: ['P-1'] });
    const submit = await msk.post(`/api/v1/workflow/documents/GRN/${grn.id}/submit`).set('Idempotency-Key', `ser-${grn.id}`).send({});
    expect(submit.status).toBe(409);
    expect(submit.body.detail ?? submit.body.title).toMatch(/serial number for each unit \(1 of 2/);
    await expect(db.transaction((trx) => inv.postGrn(trx, grn.id, ctx))).rejects.toThrow(/1 of 2/);
  });

  let grnLineId: string;
  it('posting a GRN puts the units in the serial register and refuses a serial received twice', async () => {
    const grn = await inv.createGrn(db, { storeId: storeA.id, supplierName: 'Acme', receivedOn: '2026-11-21' }, uid);
    const line = await inv.addGrnLine(db, grn.id, { variantId: tracked.id, quantity: 3, unitCost: 2500, serialNos: ['NK-001', 'NK-002', 'NK-003'] });
    grnLineId = line.id;
    await db.transaction((trx) => inv.postGrn(trx, grn.id, ctx));

    const units = await listSerials(db, { variantId: tracked.id });
    expect(units.map((u: any) => [u.serial_no, u.status, u.store_id])).toEqual([
      ['NK-001', 'in_stock', storeA.id], ['NK-002', 'in_stock', storeA.id], ['NK-003', 'in_stock', storeA.id],
    ]);
    expect(units[0].grn_id).toBe(grn.id);

    const again = await inv.createGrn(db, { storeId: storeB.id, supplierName: 'Acme', receivedOn: '2026-11-21' }, uid);
    await expect(inv.addGrnLine(db, again.id, { variantId: tracked.id, quantity: 1, unitCost: 2500, serialNos: ['nk-002'] })).rejects.toThrow(/already received, serial NK-002/);
  });

  it('a transfer names units in the source store and moves them', async () => {
    const t = await inv.createStoreTransfer(db, { fromStoreId: storeA.id, toStoreId: storeB.id }, uid);
    await expect(inv.addStoreTransferLine(db, t.id, { variantId: tracked.id, quantity: 1 })).rejects.toThrow(/choose 1 serial number/);
    await expect(inv.addStoreTransferLine(db, t.id, { variantId: tracked.id, quantity: 1, serialNos: ['NK-999'] })).rejects.toThrow(/not in stock in this store, serial NK-999/);
    await inv.addStoreTransferLine(db, t.id, { variantId: tracked.id, quantity: 1, serialNos: ['nk-003'] });
    const other = await ctxFor(DEMO.hamu);
    await db.transaction((trx) => inv.postStoreTransfer(trx, t.id, other));
    const u = await db('inventory.serial_unit').where({ variant_id: tracked.id, serial_no: 'NK-003' }).first();
    expect(u.store_id).toBe(storeB.id);
    expect(u.status).toBe('in_stock');
  });

  it('an issue names the units handed over and marks them issued', async () => {
    const req = await inv.createRequisition(db, { storeId: storeA.id, requestingDeptId: healthId, purpose: 'Phones for nurses' }, uid);
    const rl = await inv.addRequisitionLine(db, req.id, { variantId: tracked.id, qtyRequested: 2 });
    await db('inventory.requisition').where({ id: req.id }).update({ state: 'open' });

    await expect(inv.createIssue(db, req.id, [{ requisitionLineId: rl.id, variantId: tracked.id, qtyIssued: 1, serialNos: ['NK-003'] }], uid))
      .rejects.toThrow(/not in stock in this store, serial NK-003/); // it moved to store B
    await expect(inv.createIssue(db, req.id, [{ requisitionLineId: rl.id, variantId: tracked.id, qtyIssued: 2, serialNos: ['NK-001'] }], uid))
      .rejects.toThrow(/choose 2 serial numbers/);

    const issue = await inv.createIssue(db, req.id, [{ requisitionLineId: rl.id, variantId: tracked.id, qtyIssued: 1, serialNos: ['NK-001'] }], uid);
    await db.transaction((trx) => inv.postIssue(trx, issue.id, ctx));
    const got = await inv.getIssue(db, issue.id);
    expect(got.lines[0].serial_nos).toEqual(['NK-001']);

    const units = await listSerials(db, { variantId: tracked.id });
    const byNo = Object.fromEntries(units.map((u: any) => [u.serial_no, u]));
    expect(byNo['NK-001']).toMatchObject({ status: 'issued', store_id: null, issue_id: issue.id });
    expect(byNo['NK-001'].issued_to_dept).toBeTruthy();
    expect(byNo['NK-002']).toMatchObject({ status: 'in_stock', store_id: storeA.id });
    expect((await listSerials(db, { storeId: storeA.id, status: 'in_stock', variantId: tracked.id })).map((u: any) => u.serial_no)).toEqual(['NK-002']);
    expect((await listSerials(db, { q: 'k-00' })).map((u: any) => u.serial_no)).toEqual(['NK-001', 'NK-002', 'NK-003']);
  });

  it('a capitalised unit takes its serial into its draft asset registration', async () => {
    const grn = await inv.createGrn(db, { storeId: storeA.id, supplierName: 'Dell', receivedOn: '2026-11-22' }, uid);
    await inv.addGrnLine(db, grn.id, { variantId: capTracked.id, quantity: 2, unitCost: 120000, serialNos: ['DL-A', 'DL-B'] });
    await db.transaction((trx) => inv.postGrn(trx, grn.id, ctx));
    const regs = await db('assets.registration').whereRaw("attrs->'source'->>'grn_id' = ?", [grn.id]).orderByRaw("(attrs->'source'->>'unit_index')::int");
    expect(regs.map((r) => r.serial_no)).toEqual(['DL-A', 'DL-B']);
    const units = await db('inventory.serial_unit').where({ variant_id: capTracked.id }).orderBy('serial_no');
    expect(units.map((u) => u.asset_reg_id)).toEqual(regs.map((r) => r.id));
  });

  it('serves the register over the API', async () => {
    const res = await msk.get('/api/v1/inventory/serials').query({ variantId: tracked.id, status: 'in_stock' });
    expect(res.status).toBe(200);
    expect(res.body.map((u: any) => u.serial_no)).toEqual(['NK-002', 'NK-003']);
    const grn = await msk.get(`/api/v1/inventory/grns/${(await db('inventory.grn_line').where({ id: grnLineId }).first()).grn_id}`);
    expect(grn.body.lines[0]).toMatchObject({ serial_tracked: true, serial_nos: ['NK-001', 'NK-002', 'NK-003'] });
  });
});
