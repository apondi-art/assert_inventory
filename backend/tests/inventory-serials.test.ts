import { describe, it, expect, beforeAll } from 'vitest';
import { ctxFor, db, deptId, DEMO, loginAs, prepare } from './helpers.js';
import type { Agent } from './helpers.js';
import * as inv from '../src/modules/inventory/inventory.service.js';
import * as legal from '../src/modules/legal_registers/legal.service.js';
import { checkStockSerials, cleanSerials, listSerials, serialStock } from '../src/modules/inventory/serials.js';
import { registerInventoryHandlers } from '../src/modules/inventory/inventory.handlers.js';
import type { Ctx } from '../src/platform/context.js';

describe('inventory: serial numbers for stock items', () => {
  let ctx: Ctx;
  let uid: string;
  let msk: Agent;
  let healthId: string;
  // Stores belong to a department no other test numbers GRNs in: core.test expects a fresh HEALTH series.
  let storeDeptId: string;
  let itemId: string;
  let tracked: { id: string };
  let plain: { id: string };
  let capTracked: { id: string };
  let storeA: { id: string };
  let storeB: { id: string };
  let n = 0;

  const store = (name: string) => inv.createStore(db, { code: `SER-${++n}`, name, storeType: 'departmental', departmentId: storeDeptId }, uid);
  const trackedVariant = (name: string) => inv.createVariant(db, { itemId, code: `SER-V${++n}`, name, serialTracked: true }, uid);
  const serials = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix}-${String(i + 1).padStart(4, '0')}`);

  /** Receive `qty` units into a store on a posted GRN, with whatever serials are given. */
  async function receive(variantId: string, storeId: string, qty: number, serialNos: string[] = []) {
    const grn = await inv.createGrn(db, { storeId, supplierName: 'Acme', receivedOn: '2026-11-20' }, uid);
    await inv.addGrnLine(db, grn.id, { variantId, quantity: qty, unitCost: 2500, serialNos });
    await db.transaction((trx) => inv.postGrn(trx, grn.id, ctx));
    return grn;
  }

  /** The stock balance and the serials in stock, side by side. */
  async function inStore(variantId: string, storeId: string) {
    const s = await serialStock(db, variantId, storeId);
    return { balance: s.balance, serialsInStock: s.recorded };
  }

  beforeAll(async () => {
    registerInventoryHandlers();
    await prepare();
    ctx = await ctxFor(DEMO.msk);
    uid = ctx.user.id;
    msk = await loginAs(DEMO.msk);
    healthId = await deptId('HEALTH');
    storeDeptId = await deptId('AGRIC');
    const cat = await inv.createCategory(db, { code: 'SER-CAT', name: 'Serial test' }, uid);
    const item = await inv.createItem(db, { code: 'SER-ITEM', name: 'Phone', categoryId: cat.id, unitOfMeasure: 'Pieces' }, uid);
    itemId = item.id;
    tracked = await inv.createVariant(db, { itemId, code: 'SER-PHONE', name: 'Nokia 105', serialTracked: true }, uid);
    plain = await inv.createVariant(db, { itemId, code: 'SER-CASE', name: 'Phone case' }, uid);
    capTracked = await inv.createVariant(db, {
      itemId, code: 'SER-LAPTOP', name: 'Dell Latitude', serialTracked: true,
      capitalisationFlag: true, capitalisationThreshold: 50000, assetClassCode: 'ICT',
    }, uid);
    storeA = await store('Serial store A');
    storeB = await store('Serial store B');
  });

  it('cleans serial lists and refuses repeats, ignoring case', () => {
    expect(cleanSerials([' A1 ', '', 'b2'])).toEqual(['A1', 'b2']);
    expect(() => cleanSerials(['abc', 'ABC'])).toThrow(/more than once/);
  });

  it('accepts a partial list on a GRN line but not more serials than units, or serials for an untracked item', async () => {
    const grn = await inv.createGrn(db, { storeId: storeA.id, supplierName: 'Acme', receivedOn: '2026-11-20' }, uid);
    const line = await inv.addGrnLine(db, grn.id, { variantId: tracked.id, quantity: 3, unitCost: 2500, serialNos: ['SN-1'] });
    expect(line.serial_nos).toEqual(['SN-1']);
    await expect(inv.updateGrnLine(db, line.id, { serialNos: ['SN-1', 'SN-2', 'SN-3', 'SN-4'] })).rejects.toThrow(/4 serial numbers given for 3 units/);
    await expect(inv.addGrnLine(db, grn.id, { variantId: plain.id, quantity: 2, unitCost: 100, serialNos: ['X'] })).rejects.toThrow(/not tracked/);
    await expect(inv.updateGrnLine(db, line.id, { quantity: 2.5 })).rejects.toThrow(/whole number/);
  });

  it('serials are optional: a GRN with some or none submits and posts, and only the given ones enter the register', async () => {
    const phone = await trackedVariant('Optional serials phone');
    const s = await store('Optional serials store');
    const grn = await inv.createGrn(db, { storeId: s.id, supplierName: 'Acme', receivedOn: '2026-11-20' }, uid);
    await inv.addGrnLine(db, grn.id, { variantId: phone.id, quantity: 3, unitCost: 2500, serialNos: ['OPT-1'] });
    const submit = await msk.post(`/api/v1/workflow/documents/GRN/${grn.id}/submit`).set('Idempotency-Key', `ser-${grn.id}`).send({});
    expect(submit.status, JSON.stringify(submit.body)).toBeLessThan(300);
    await db.transaction((trx) => inv.postGrn(trx, grn.id, ctx));
    await receive(phone.id, s.id, 2); // none at all

    expect(await serialStock(db, phone.id, s.id)).toEqual({ balance: 5, recorded: 1, unrecorded: 4 });
    expect((await listSerials(db, { variantId: phone.id })).rows.map((u: any) => u.serial_no)).toEqual(['OPT-1']);
  });

  let grnLineId: string;
  it('posting a GRN puts the units in the serial register and refuses a serial received twice', async () => {
    const grn = await inv.createGrn(db, { storeId: storeA.id, supplierName: 'Acme', receivedOn: '2026-11-21' }, uid);
    const line = await inv.addGrnLine(db, grn.id, { variantId: tracked.id, quantity: 3, unitCost: 2500, serialNos: ['NK-001', 'NK-002', 'NK-003'] });
    grnLineId = line.id;
    await db.transaction((trx) => inv.postGrn(trx, grn.id, ctx));

    const { rows: units } = await listSerials(db, { variantId: tracked.id });
    expect(units.map((u: any) => [u.serial_no, u.status, u.store_id])).toEqual([
      ['NK-001', 'in_stock', storeA.id], ['NK-002', 'in_stock', storeA.id], ['NK-003', 'in_stock', storeA.id],
    ]);
    expect(units[0].grn_id).toBe(grn.id);

    const again = await inv.createGrn(db, { storeId: storeB.id, supplierName: 'Acme', receivedOn: '2026-11-21' }, uid);
    await expect(inv.addGrnLine(db, again.id, { variantId: tracked.id, quantity: 1, unitCost: 2500, serialNos: ['nk-002'] })).rejects.toThrow(/already received, serial NK-002/);
  });

  it('a transfer names units in the source store and moves them', async () => {
    const t = await inv.createStoreTransfer(db, { fromStoreId: storeA.id, toStoreId: storeB.id }, uid);
    // Every unit in store A has a serial, so the one that moves must be named.
    await expect(inv.addStoreTransferLine(db, t.id, { variantId: tracked.id, quantity: 1 })).rejects.toThrow(/choose at least 1 serial number/);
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
      .rejects.toThrow(/choose at least 2 serial numbers/);

    const issue = await inv.createIssue(db, req.id, [{ requisitionLineId: rl.id, variantId: tracked.id, qtyIssued: 1, serialNos: ['NK-001'] }], uid);
    await db.transaction((trx) => inv.postIssue(trx, issue.id, ctx));
    const got = await inv.getIssue(db, issue.id);
    expect(got.lines[0].serial_nos).toEqual(['NK-001']);

    const { rows: units } = await listSerials(db, { variantId: tracked.id });
    const byNo = Object.fromEntries(units.map((u: any) => [u.serial_no, u]));
    expect(byNo['NK-001']).toMatchObject({ status: 'issued', store_id: null, issue_id: issue.id, store_name: 'Serial store A' });
    expect(byNo['NK-001'].issued_to_dept).toBeTruthy();
    expect(byNo['NK-002']).toMatchObject({ status: 'in_stock', store_id: storeA.id });
    expect((await listSerials(db, { storeId: storeA.id, status: 'in_stock', variantId: tracked.id })).rows.map((u: any) => u.serial_no)).toEqual(['NK-002']);
    expect((await listSerials(db, { q: 'k-00' })).rows.map((u: any) => u.serial_no)).toEqual(['NK-001', 'NK-002', 'NK-003']);
  });

  it('units with no serial can be issued and transferred without naming any, until only units with a serial are left', async () => {
    const phone = await trackedVariant('Mixed phone');
    const from = await store('Mixed from');
    const to = await store('Mixed to');
    await receive(phone.id, from.id, 4, ['MX-1', 'MX-2']); // 2 with a serial, 2 without

    // Two units without a serial: moving 2 needs none named; moving 3 needs 1.
    const t = await inv.createStoreTransfer(db, { fromStoreId: from.id, toStoreId: to.id }, uid);
    await expect(inv.addStoreTransferLine(db, t.id, { variantId: phone.id, quantity: 3 })).rejects.toThrow(/choose at least 1 serial number \(0 chosen\)\. Only 2 units/);
    await inv.addStoreTransferLine(db, t.id, { variantId: phone.id, quantity: 2 });
    await db.transaction(async (trx) => inv.postStoreTransfer(trx, t.id, await ctxFor(DEMO.hamu)));
    expect(await inStore(phone.id, from.id)).toEqual({ balance: 2, serialsInStock: 2 });

    // Now every unit left has a serial, so an issue must name them.
    const req = await inv.createRequisition(db, { storeId: from.id, requestingDeptId: healthId, purpose: 'Phones' }, uid);
    const rl = await inv.addRequisitionLine(db, req.id, { variantId: phone.id, qtyRequested: 1 });
    await db('inventory.requisition').where({ id: req.id }).update({ state: 'open' });
    await expect(inv.createIssue(db, req.id, [{ requisitionLineId: rl.id, variantId: phone.id, qtyIssued: 1 }], uid)).rejects.toThrow(/choose at least 1/);
    const issue = await inv.createIssue(db, req.id, [{ requisitionLineId: rl.id, variantId: phone.id, qtyIssued: 1, serialNos: ['MX-2'] }], uid);
    await db.transaction((trx) => inv.postIssue(trx, issue.id, ctx));
    expect(await inStore(phone.id, from.id)).toEqual({ balance: 1, serialsInStock: 1 });
  });

  it('an issue can record the serials of units that had none, next to units picked from stock (#57)', async () => {
    const phone = await trackedVariant('Captured phone');
    const s = await store('Capture store');
    await receive(phone.id, s.id, 4, ['CP-1', 'CP-2']); // 2 with a serial, 2 without
    const req = await inv.createRequisition(db, { storeId: s.id, requestingDeptId: healthId, purpose: 'Phones' }, uid);
    const rl = await inv.addRequisitionLine(db, req.id, { variantId: phone.id, qtyRequested: 3 });
    await db('inventory.requisition').where({ id: req.id }).update({ state: 'open' });
    const line = (serialNos: string[], capturedSerialNos: string[], qtyIssued = 3) =>
      [{ requisitionLineId: rl.id, variantId: phone.id, qtyIssued, serialNos, capturedSerialNos }];

    await expect(inv.createIssue(db, req.id, line(['CP-1'], ['CP-2']), uid)).rejects.toThrow(/serial CP-2 is already on the register\. Choose it from stock/);
    await expect(inv.createIssue(db, req.id, line(['CP-1'], ['cp-1']), uid)).rejects.toThrow(/listed more than once/);
    await expect(inv.createIssue(db, req.id, line(['CP-1'], ['NEW-1', 'NEW-2', 'NEW-3']), uid)).rejects.toThrow(/4 serial numbers given for 3 units/);
    await expect(inv.createIssue(db, req.id, line([], ['NEW-1', 'NEW-2']), uid)).rejects.toThrow(/choose at least 1 serial number/);
    await expect(checkStockSerials(db, plain.id, s.id, 1, [], { captured: ['NEW-1'] })).rejects.toThrow(/is not tracked by serial number/);

    // Through the API, so the new field gets past request validation.
    const res = await msk.post(`/api/v1/inventory/requisitions/${req.id}/issues`).send({ lines: line(['CP-1'], ['new-1', 'NEW-2']) });
    expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
    expect(res.body.lines[0]).toMatchObject({ serial_nos: ['CP-1'], captured_serial_nos: ['new-1', 'NEW-2'] });

    expect(await inStore(phone.id, s.id)).toEqual({ balance: 1, serialsInStock: 1 });
    const { rows } = await listSerials(db, { variantId: phone.id, q: 'new' });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ serial_no: 'new-1', status: 'issued', store_id: null, issue_id: res.body.id, store_name: 'Capture store', received_on: null, grn_id: null });
    expect(rows[0].issued_to_dept).toBeTruthy();
  });

  it('a transfer can record the serials of units that had none; they arrive in stock, and a serial is recorded once', async () => {
    const phone = await trackedVariant('Moved phone');
    const from = await store('Capture from');
    const to = await store('Capture to');
    await receive(phone.id, from.id, 3);

    const t1 = await inv.createStoreTransfer(db, { fromStoreId: from.id, toStoreId: to.id }, uid);
    await inv.addStoreTransferLine(db, t1.id, { variantId: phone.id, quantity: 2, capturedSerialNos: ['TR-1', 'TR-2'] });
    // A second draft typing the same serial passes for now, but can't post once the first has.
    const t2 = await inv.createStoreTransfer(db, { fromStoreId: from.id, toStoreId: to.id }, uid);
    await inv.addStoreTransferLine(db, t2.id, { variantId: phone.id, quantity: 1, capturedSerialNos: ['tr-2'] });

    const other = await ctxFor(DEMO.hamu);
    await db.transaction((trx) => inv.postStoreTransfer(trx, t1.id, other));
    expect(await inStore(phone.id, from.id)).toEqual({ balance: 1, serialsInStock: 0 });
    expect(await inStore(phone.id, to.id)).toEqual({ balance: 2, serialsInStock: 2 });
    const tr1 = (await listSerials(db, { variantId: phone.id, q: 'TR-1' })).rows[0];
    expect(tr1).toMatchObject({ status: 'in_stock', store_id: to.id, transfer_id: t1.id, received_on: null });

    await expect(db.transaction((trx) => inv.postStoreTransfer(trx, t2.id, other))).rejects.toThrow(/serial TR-2 is already on the register\. Check the serial/);
    expect(await inStore(phone.id, from.id)).toEqual({ balance: 1, serialsInStock: 0 });
  });

  it('a stock-take shortfall and a write-off keep the serial register in step with the balance', async () => {
    const phone = await trackedVariant('Counted phone');
    const s = await store('Count store');
    await receive(phone.id, s.id, 5, ['CT-1', 'CT-2', 'CT-3', 'CT-4', 'CT-5']);
    expect(await inStore(phone.id, s.id)).toEqual({ balance: 5, serialsInStock: 5 });

    // Count 3 of 5: the two missing units must be named.
    const stk = await inv.createStocktake(db, { storeId: s.id, countDate: '2026-11-25' }, uid);
    const line = (await inv.getStocktake(db, stk.id)).lines[0];
    expect(line.serial_tracked).toBe(true);
    await inv.updateStocktakeLine(db, line.id, 3, null, ['CT-4']); // a draft may name fewer
    const submit = await msk.post(`/api/v1/workflow/documents/STK/${stk.id}/submit`).set('Idempotency-Key', `stk-${stk.id}`).send({});
    expect(submit.status).toBe(400);
    expect(submit.body.detail ?? submit.body.title).toMatch(/choose at least 2 serial numbers \(1 chosen\)/);
    await expect(db.transaction((trx) => inv.postStocktake(trx, stk.id, ctx))).rejects.toThrow(/choose at least 2/);
    await expect(inv.updateStocktakeLine(db, line.id, 3, null, ['CT-4', 'CT-9'])).rejects.toThrow(/not in stock in this store, serial CT-9/);
    await expect(inv.updateStocktakeLine(db, line.id, 5, null, ['CT-4'])).rejects.toThrow(/only recorded for a line whose count differs/);

    await inv.updateStocktakeLine(db, line.id, 3, null, ['CT-4', 'CT-5']);
    await db.transaction((trx) => inv.postStocktake(trx, stk.id, ctx));
    expect(await inStore(phone.id, s.id)).toEqual({ balance: 3, serialsInStock: 3 });
    const ct4 = await db('inventory.serial_unit').where({ variant_id: phone.id, serial_no: 'CT-4' }).first();
    expect(ct4).toMatchObject({ status: 'missing', store_id: null, last_store_id: s.id, stocktake_id: stk.id });

    // Write off 2 of the 3 left: they must be named too.
    await expect(legal.createStockLoss(db, { storeId: s.id, variantId: phone.id, lossType: 'damage', quantity: 2, lossDate: '2026-11-26' }, uid))
      .rejects.toThrow(/choose at least 2 serial numbers/);
    const loss = await legal.createStockLoss(db, { storeId: s.id, variantId: phone.id, lossType: 'damage', quantity: 2, lossDate: '2026-11-26', serialNos: ['CT-1', 'ct-2'] }, uid);
    await legal.approveStockLoss(db, loss.id, (await ctxFor(DEMO.hamu)).user.id);
    expect(await inStore(phone.id, s.id)).toEqual({ balance: 1, serialsInStock: 1 });
    expect(await db('inventory.serial_unit').where({ variant_id: phone.id, status: 'written_off' }).orderBy('serial_no').pluck('serial_no')).toEqual(['CT-1', 'CT-2']);
    expect((await listSerials(db, { variantId: phone.id, storeId: s.id, status: 'in_stock' })).rows.map((u: any) => u.serial_no)).toEqual(['CT-3']);
  });

  it('a stock-take surplus can name the units found: a missing unit comes back, a new serial is added', async () => {
    const phone = await trackedVariant('Found phone');
    const s = await store('Found store');
    await receive(phone.id, s.id, 2, ['FD-1', 'FD-2']);
    const short = await inv.createStocktake(db, { storeId: s.id, countDate: '2026-11-25' }, uid);
    const l1 = (await inv.getStocktake(db, short.id)).lines[0];
    await inv.updateStocktakeLine(db, l1.id, 1, null, ['FD-2']);
    await db.transaction((trx) => inv.postStocktake(trx, short.id, ctx));

    const over = await inv.createStocktake(db, { storeId: s.id, countDate: '2026-11-27' }, uid);
    const l2 = (await inv.getStocktake(db, over.id)).lines[0];
    await expect(inv.updateStocktakeLine(db, l2.id, 3, null, ['FD-1'])).rejects.toThrow(/already on the register, serial FD-1/);
    await inv.updateStocktakeLine(db, l2.id, 3, null, ['fd-2', 'FD-3']);
    await db.transaction((trx) => inv.postStocktake(trx, over.id, ctx));
    expect(await inStore(phone.id, s.id)).toEqual({ balance: 3, serialsInStock: 3 });
    const fd2 = await db('inventory.serial_unit').where({ variant_id: phone.id, serial_no: 'FD-2' }).first();
    expect(fd2).toMatchObject({ status: 'in_stock', store_id: s.id, removed_on: null });
  });

  it('a stock-take posted after stock moved applies its variance to the balance as it is then', async () => {
    const phone = await trackedVariant('Moving phone');
    const s = await store('Moving store');
    await receive(phone.id, s.id, 5, serials('MV', 5));

    // Count 5 as 3 and name the 2 missing, then 2 more arrive before the count is posted.
    const stk = await inv.createStocktake(db, { storeId: s.id, countDate: '2026-11-25' }, uid);
    const line = (await inv.getStocktake(db, stk.id)).lines[0];
    await inv.updateStocktakeLine(db, line.id, 3, null, ['MV-0004', 'MV-0005']);
    await receive(phone.id, s.id, 2, ['MV-0006', 'MV-0007']);
    expect(await inStore(phone.id, s.id)).toEqual({ balance: 7, serialsInStock: 7 });

    await db.transaction((trx) => inv.postStocktake(trx, stk.id, ctx));
    expect(await inStore(phone.id, s.id)).toEqual({ balance: 5, serialsInStock: 5 });
    const adj = await db('inventory.stock_ledger').where({ reference_id: stk.id }).first();
    expect(adj.movement_type).toBe('ADJ');
    expect(Number(adj.running_qty)).toBe(5);
    expect(Number(adj.qty_out)).toBe(2);
  });

  it('refuses to post a stock-take whose shortfall is more than the store now holds', async () => {
    const s = await store('Emptied store');
    const caseV = await inv.createVariant(db, { itemId, code: `SER-V${++n}`, name: 'Spare case' }, uid);
    await receive(caseV.id, s.id, 5);
    const stk = await inv.createStocktake(db, { storeId: s.id, countDate: '2026-11-25' }, uid);
    const line = (await inv.getStocktake(db, stk.id)).lines[0];
    await inv.updateStocktakeLine(db, line.id, 3, null);
    // 4 are written off before the count is posted, leaving 1: taking 2 more would go below zero.
    const loss = await legal.createStockLoss(db, { storeId: s.id, variantId: caseV.id, lossType: 'damage', quantity: 4, lossDate: '2026-11-26' }, uid);
    await legal.approveStockLoss(db, loss.id, (await ctxFor(DEMO.hamu)).user.id);

    await expect(db.transaction((trx) => inv.postStocktake(trx, stk.id, ctx)))
      .rejects.toThrow(/Phone \(Spare case\): the count is 2 short, but only 1 are in the store now/);
    expect(Number((await inv.getStockBalance(db, caseV.id, s.id))?.quantity)).toBe(1);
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
    expect(res.body.rows.map((u: any) => u.serial_no)).toEqual(['NK-002', 'NK-003']);
    expect(res.body.total).toBe(2);
    const grn = await msk.get(`/api/v1/inventory/grns/${(await db('inventory.grn_line').where({ id: grnLineId }).first()).grn_id}`);
    expect(grn.body.lines[0]).toMatchObject({ serial_tracked: true, serial_nos: ['NK-001', 'NK-002', 'NK-003'] });
  });

  it('pages a long register and searches all of it on the server', async () => {
    const meter = await trackedVariant('Water meter');
    const s = await store('Meter store');
    await receive(meter.id, s.id, 620, serials('MT', 620));

    const first = await msk.get('/api/v1/inventory/serials').query({ variantId: meter.id, storeId: s.id, status: 'in_stock' });
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ total: 620, limit: 100, offset: 0, tracked: true, stock: { balance: 620, recorded: 620, unrecorded: 0 } });
    expect(first.body.rows).toHaveLength(100);

    const last = await msk.get('/api/v1/inventory/serials').query({ variantId: meter.id, limit: 500, offset: 500 });
    expect(last.body.rows.map((u: any) => u.serial_no).at(-1)).toBe('MT-0620');
    expect(last.body.rows).toHaveLength(120);

    const found = await msk.get('/api/v1/inventory/serials').query({ variantId: meter.id, storeId: s.id, status: 'in_stock', q: 'mt-0600' });
    expect(found.body.rows.map((u: any) => u.serial_no)).toEqual(['MT-0600']);
    expect(found.body.total).toBe(1);
  });
});
