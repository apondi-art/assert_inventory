import { describe, it, expect, beforeAll } from 'vitest';
import { ctxFor, db, DEMO, deptId, prepare } from './helpers.js';
import { submit, act } from '../src/modules/workflow/engine.js';
import { registerAssetHandlers } from '../src/modules/assets/handlers.js';
import { registerAssetDatasets } from '../src/modules/assets/datasets.js';
import { createTransfer, createOwnerChange, postOwnerChange, createLease, listLeases as listAssetLeases, getLease as getAssetLease } from '../src/modules/assets/assets.service.js';
import { linkCapitalisation } from '../src/modules/projects/projects.service.js';
import { recordLeasePayment, listLeases, getLease, generatePaymentSchedule } from '../src/modules/legal_registers/legal.service.js';
import { generateTreasuryExport, narrowToDepartment } from '../src/modules/reporting/treasury.service.js';
import type { Ctx } from '../src/platform/context.js';

let health: string;
let water: string;
let seq = 0;
const newAsset = async (status = 'active') => {
  const [a] = await db('assets.asset').insert({
    asset_no: `RF/ICT/${Date.now()}/${++seq}`, class_code: 'ICT', description: 'Review follow-up laptop',
    owner_unit_id: health, location_unit_id: health, acquisition_cost: 1000, nbv: 1000, lifecycle_status: status,
  }).returning('*');
  return a;
};

beforeAll(async () => {
  await prepare();
  registerAssetHandlers();
  registerAssetDatasets();
  health = await deptId('HEALTH');
  water = await deptId('WATER');
});

describe('TRF: assets are held in transfer while it is in approval', () => {
  it('marks assets in_transfer on submit and moves them on posting', async () => {
    const daso = await ctxFor(DEMO.dasoHealth);
    const asset = await newAsset();
    const trn = await createTransfer(db, daso, { fromDeptId: health, toDeptId: water, lines: [{ assetId: asset.id }] });
    const inst = await db.transaction((trx) => submit(trx, daso, 'TRF', trn.id));
    expect((await db('assets.asset').where({ id: asset.id }).first()).lifecycle_status).toBe('in_transfer');
    expect((await db('assets.transfer').where({ id: trn.id }).first()).state).toBe('in_approval');

    for (const who of [DEMO.dacoHealth, DEMO.dacoWater, DEMO.hamu]) {
      const ctx = await ctxFor(who);
      await db.transaction((trx) => act(trx, ctx, inst.id, { action: 'approve' }));
    }
    const after = await db('assets.asset').where({ id: asset.id }).first();
    expect(after.lifecycle_status).toBe('active');
    expect(after.owner_unit_id).toBe(water);
    expect((await db('assets.transfer').where({ id: trn.id }).first()).state).toBe('posted');
  });

  it('releases the assets when the transfer is rejected', async () => {
    const daso = await ctxFor(DEMO.dasoHealth);
    const asset = await newAsset();
    const trn = await createTransfer(db, daso, { fromDeptId: health, toDeptId: water, lines: [{ assetId: asset.id }] });
    const inst = await db.transaction((trx) => submit(trx, daso, 'TRF', trn.id));
    const daco = await ctxFor(DEMO.dacoHealth);
    await db.transaction((trx) => act(trx, daco, inst.id, { action: 'reject', comment: 'Not now' }));
    expect((await db('assets.asset').where({ id: asset.id }).first()).lifecycle_status).toBe('active');
  });

  it('refuses to submit a transfer of an asset that is not active', async () => {
    const daso = await ctxFor(DEMO.dasoHealth);
    const asset = await newAsset('signed_out');
    const trn = await createTransfer(db, daso, { fromDeptId: health, toDeptId: water, lines: [{ assetId: asset.id }] });
    await expect(db.transaction((trx) => submit(trx, daso, 'TRF', trn.id))).rejects.toThrow(/signed out and cannot be transferred/);
    expect((await db('assets.asset').where({ id: asset.id }).first()).lifecycle_status).toBe('signed_out');
  });
});

describe('WIP capitalisation link', () => {
  let ctx: Ctx;
  const project = async (state = 'active') => (await db('projects.wip_project').insert({
    name: 'Borehole', project_type: 'borehole', owner_unit_id: water, state, wip_balance: 250000,
  }).returning('*'))[0];
  const cap = async (state = 'posted') => (await db('assets.capitalisation').insert({
    state, capitalisation_date: '2026-11-20', doc_no: `CAP-RF-${++seq}`,
  }).returning('*'))[0];

  beforeAll(async () => { ctx = await ctxFor(DEMO.amuo); });

  it('stores the capitalisation, clears the WIP balance and audits it', async () => {
    const p = await project();
    const c = await cap();
    await db.transaction((trx) => linkCapitalisation(trx, ctx, p.id, c.id));
    const row = await db('projects.wip_project').where({ id: p.id }).first();
    expect(row).toMatchObject({ state: 'capitalised', capitalisation_id: c.id, updated_by: ctx.user.id });
    expect(Number(row.wip_balance)).toBe(0);
    expect(await db('audit.audit_event').where({ object_type: 'wip_project', object_id: p.id }).first()).toBeTruthy();
  });

  it('rejects an unknown or unposted capitalisation', async () => {
    const p = await project();
    await expect(db.transaction((trx) => linkCapitalisation(trx, ctx, p.id, '00000000-0000-0000-0000-000000000000'))).rejects.toThrow(/Capitalisation/);
    const draft = await cap('draft');
    await expect(db.transaction((trx) => linkCapitalisation(trx, ctx, p.id, draft.id))).rejects.toThrow(/posted capitalisation/);
    expect((await db('projects.wip_project').where({ id: p.id }).first()).state).toBe('active');
  });

  it('rejects a project already capitalised, or a capitalisation already used', async () => {
    const p = await project();
    const c = await cap();
    await db.transaction((trx) => linkCapitalisation(trx, ctx, p.id, c.id));
    await expect(db.transaction((trx) => linkCapitalisation(trx, ctx, p.id, c.id))).rejects.toThrow(/capitalised project/);
    const p2 = await project();
    await expect(db.transaction((trx) => linkCapitalisation(trx, ctx, p2.id, c.id))).rejects.toThrow(/already closed another project/);
  });
});

describe('lease payment', () => {
  it('records the payment and an audit event naming who recorded it', async () => {
    const ctx = await ctxFor(DEMO.facc);
    const [lease] = await db('assets.lease').insert({ lease_type: 'in', lessor_name: 'Acme', description: 'Office space', start_date: '2026-01-01', end_date: '2027-01-01' }).returning('*');
    const [pay] = await db('legal.lease_payment').insert({ lease_id: lease.id, payment_no: 1, due_date: '2026-02-01', amount: 1000 }).returning('*');
    await db.transaction((trx) => recordLeasePayment(trx, ctx, lease.id, pay.id, { paidOn: '2026-02-01', paymentRef: 'EFT-1' }));
    expect((await db('legal.lease_payment').where({ id: pay.id }).first()).state).toBe('paid');
    const ev = await db('audit.audit_event').where({ object_type: 'lease_payment', object_id: pay.id }).first();
    expect(ev.user_id).toBe(ctx.user.id);
  });
});

describe('leases are scoped by department', () => {
  let waterLease: { id: string };
  let healthLease: { id: string };
  let orphanLease: { id: string };
  const lease = async (ownerUnitId: string | null, extra: Record<string, unknown> = {}) => (await db('assets.lease').insert({
    lease_type: 'in', lessor_name: 'Acme', description: `Scoped lease ${++seq}`, start_date: '2026-01-01', end_date: '2026-06-30',
    annual_rent: 120000, owner_unit_id: ownerUnitId, ...extra,
  }).returning('*'))[0];
  // FACC holds registers.legal.create county-wide; narrow it to Health to test refusals.
  const healthOnly = (ctx: Ctx): Ctx => ({ ...ctx, user: { ...ctx.user, grants: [{ role: 'FACC' as const, scopeType: 'department' as const, scopeIds: [health] }], extraGrants: [] } });

  beforeAll(async () => {
    waterLease = await lease(water);
    healthLease = await lease(health);
    orphanLease = await lease(null);
  });

  it('legal register: a Health DACO sees Health leases only', async () => {
    const daco = await ctxFor(DEMO.dacoHealth);
    const ids = (await listLeases(db, daco)).map((l) => l.id);
    expect(ids).toContain(healthLease.id);
    expect(ids).not.toContain(waterLease.id);
    expect(ids).not.toContain(orphanLease.id);
    await expect(getLease(db, daco, waterLease.id)).rejects.toThrow(/permission|forbidden/i);
    await expect(getLease(db, daco, orphanLease.id)).rejects.toThrow(/permission|forbidden/i);
    expect((await getLease(db, daco, healthLease.id)).id).toBe(healthLease.id);
  });

  it('legal register: county-wide roles see every lease, including ones with no department', async () => {
    const facc = await ctxFor(DEMO.facc);
    const ids = (await listLeases(db, facc)).map((l) => l.id);
    expect(ids).toEqual(expect.arrayContaining([healthLease.id, waterLease.id, orphanLease.id]));
  });

  it('a department grant covers leases owned by its sub-units', async () => {
    const [station] = await db('core.org_unit').insert({ code: `HST${Date.now()}`, name: 'Health sub-unit', kind: 'station', parent_id: health }).returning('*');
    const sub = await lease(station.id);
    const daco = await ctxFor(DEMO.dacoHealth);
    expect((await listLeases(db, daco)).map((l) => l.id)).toContain(sub.id);
  });

  it('assets module: a Health DASO lists and opens Health leases only', async () => {
    const daso = await ctxFor(DEMO.dasoHealth);
    const ids = (await listAssetLeases(db, daso, { pageSize: 200 })).data.map((l: { id: string }) => l.id);
    expect(ids).toContain(healthLease.id);
    expect(ids).not.toContain(waterLease.id);
    await expect(getAssetLease(db, daso, waterLease.id)).rejects.toThrow(/permission|forbidden/i);
  });

  it('assets module: new leases need a department in the caller\'s scope', async () => {
    const daso = await ctxFor(DEMO.dasoHealth);
    const base = { leaseType: 'in' as const, startDate: '2026-01-01', description: 'New office' };
    await expect(createLease(db, daso, base)).rejects.toThrow(/department/i);
    await expect(createLease(db, daso, { ...base, ownerUnitId: water })).rejects.toThrow(/permission|forbidden/i);
    const ok = await createLease(db, daso, { ...base, ownerUnitId: health });
    expect(ok.owner_unit_id).toBe(health);

    const asset = await newAsset();
    const out = await createLease(db, daso, { ...base, leaseType: 'out', assetId: asset.id });
    expect(out.owner_unit_id).toBe(health);
    await expect(createLease(db, daso, { ...base, leaseType: 'out', assetId: asset.id, ownerUnitId: water })).rejects.toThrow(/owns the asset/);
  });

  it('refuses payment schedules and payments on leases outside the caller\'s scope', async () => {
    const narrowed = healthOnly(await ctxFor(DEMO.facc));
    await expect(generatePaymentSchedule(db, narrowed, waterLease.id)).rejects.toThrow(/permission|forbidden/i);
    await generatePaymentSchedule(db, narrowed, healthLease.id);
    expect((await db('legal.lease_payment').where({ lease_id: healthLease.id })).length).toBe(6);

    const [pay] = await db('legal.lease_payment').insert({ lease_id: waterLease.id, payment_no: 1, due_date: '2026-01-31', amount: 10000 }).returning('*');
    await expect(db.transaction((trx) => recordLeasePayment(trx, narrowed, waterLease.id, pay.id, { paidOn: '2026-01-31' }))).rejects.toThrow(/permission|forbidden/i);
    expect((await db('legal.lease_payment').where({ id: pay.id }).first()).state).toBe('pending');
  });

  it('sends the lease department to the workflow', async () => {
    const daso = await ctxFor(DEMO.dasoHealth);
    const l = await createLease(db, daso, { leaseType: 'in', startDate: '2026-01-01', description: 'Clinic annex', ownerUnitId: health });
    const inst = await db.transaction((trx) => submit(trx, daso, 'LSE', l.id));
    expect((await db('workflow.instance').where({ id: inst.id }).first()).department_id).toBe(health);
  });

  it('moves the asset\'s leases when the asset changes department (OWN and TRF)', async () => {
    const amuo = await ctxFor(DEMO.amuo);
    const viaOwn = await newAsset();
    const ownLease = await lease(health, { asset_id: viaOwn.id, lease_type: 'out' });
    const oc = await createOwnerChange(db, amuo, { assetId: viaOwn.id, toUnitId: water, reason: 'Reorganisation' });
    await db.transaction((trx) => postOwnerChange(trx, oc.id, amuo));
    expect((await db('assets.lease').where({ id: ownLease.id }).first()).owner_unit_id).toBe(water);

    const daso = await ctxFor(DEMO.dasoHealth);
    const viaTrf = await newAsset();
    const trfLease = await lease(health, { asset_id: viaTrf.id, lease_type: 'out' });
    const trn = await createTransfer(db, daso, { fromDeptId: health, toDeptId: water, lines: [{ assetId: viaTrf.id }] });
    const inst = await db.transaction((trx) => submit(trx, daso, 'TRF', trn.id));
    for (const who of [DEMO.dacoHealth, DEMO.dacoWater, DEMO.hamu]) {
      const ctx = await ctxFor(who);
      await db.transaction((trx) => act(trx, ctx, inst.id, { action: 'approve' }));
    }
    expect((await db('assets.lease').where({ id: trfLease.id }).first()).owner_unit_id).toBe(water);
  });

  it('refuses to record a payment against a lease it does not belong to', async () => {
    const facc = await ctxFor(DEMO.facc);
    const [pay] = await db('legal.lease_payment').insert({ lease_id: waterLease.id, payment_no: 2, due_date: '2026-02-28', amount: 10000 }).returning('*');
    await expect(db.transaction((trx) => recordLeasePayment(trx, facc, healthLease.id, pay.id, { paidOn: '2026-02-28' }))).rejects.toThrow(/Lease payment/);
    expect((await db('legal.lease_payment').where({ id: pay.id }).first()).state).toBe('pending');
  });
});

describe('treasury export by department', () => {
  it('narrows county and department grants to the one department', () => {
    const base = { user: { grants: [{ role: 'FACC', scopeType: 'county', scopeIds: [] }, { role: 'DASO', scopeType: 'department', scopeIds: ['a', 'b'] }], extraGrants: [] } } as unknown as Ctx;
    const n = narrowToDepartment(base, 'b');
    expect(n.user.grants).toEqual([
      { role: 'FACC', scopeType: 'department', scopeIds: ['b'] },
      { role: 'DASO', scopeType: 'department', scopeIds: ['b'] },
    ]);
  });

  it('exports only the chosen department and refuses one outside the caller\'s scope', async () => {
    const facc = await ctxFor(DEMO.facc);
    const waterAsset = await newAsset();
    await db('assets.asset').where({ id: waterAsset.id }).update({ owner_unit_id: water });
    const healthAsset = await newAsset();

    const out = await generateTreasuryExport(db, facc, 'assets', { departmentId: health });
    const text = await import('jszip').then(async ({ default: JSZip }) => {
      const zip = await JSZip.loadAsync(out.data);
      return (await zip.file('xl/sharedStrings.xml')?.async('string')) ?? '';
    });
    expect(text).toContain(healthAsset.asset_no);
    expect(text).not.toContain(waterAsset.asset_no);

    const healthOnly = { ...facc, user: { ...facc.user, grants: [{ role: 'FACC' as const, scopeType: 'department' as const, scopeIds: [health] }], extraGrants: [] } };
    await expect(generateTreasuryExport(db, healthOnly, 'assets', { departmentId: water })).rejects.toThrow(/access to this department/);
  });
});
