import { beforeAll, describe, expect, it } from 'vitest';
import { D, addMoney, money, mulMoney, subMoney, unitCost, divMoney, cmpMoney, moneyToDisplay } from '../src/utils/conventions.js';
import { addWorkingHours, workingHoursBetween } from '../src/modules/core/calendar.js';
import * as core from '../src/modules/core/core.service.js';
import { ctxFor, db, DEMO, loginAs, prepare, stepUp } from './helpers.js';

beforeAll(prepare);

describe('money (numeric 18,2, ROUND_HALF_UP)', () => {
  it('rounds half up, never as floats', () => {
    expect(money('1.005')).toBe('1.01');
    expect(money(2.675)).toBe('2.68'); // JS float would give 2.67
    expect(money('1500.50')).toBe('1500.50'); // PR #1 would have stored 1501
    expect(addMoney('0.1', '0.2')).toBe('0.30');
    expect(unitCost('12.34565')).toBe('12.3457');
    expect(divMoney('100', '3')).toBe('33.33');
    expect(subMoney('10.00', '0.01')).toBe('9.99');
    expect(cmpMoney('10.00', '10')).toBe(0);
  });
  it('matches the guide\'s depreciation worked example', () => {
    // ICT laptop KES 120,000, residual 0, 12.5% straight-line → monthly 1,250; NBV at 30 Jun 2027 = 105,000
    const monthly = D(120000).minus(0).times('0.125').div(12);
    expect(money(monthly)).toBe('1250.00');
    expect(subMoney(120000, mulMoney(monthly, 12))).toBe('105000.00');
  });
  it('formats KES', () => expect(moneyToDisplay('350000')).toMatch(/350,000\.00/));
});

describe('working-hours calendar (SLA)', () => {
  const none = new Set<string>();
  it('counts only Mon–Fri 08:00–17:00 EAT', () => {
    // Friday 2026-11-20 16:00 EAT = 13:00Z; +2h → Monday 09:00 EAT = 06:00Z
    expect(addWorkingHours(new Date('2026-11-20T13:00:00Z'), 2, none).toISOString()).toBe('2026-11-23T06:00:00.000Z');
    // 8 working hours from Monday 08:00 EAT → 16:00 EAT same day
    expect(addWorkingHours(new Date('2026-11-23T05:00:00Z'), 8, none).toISOString()).toBe('2026-11-23T13:00:00.000Z');
  });
  it('skips public holidays', () => {
    const h = new Set(['2026-12-25']);
    // Thursday 24 Dec 16:00 EAT + 2h: 1h on Thu, Fri 25th is a holiday, Sat/Sun skipped → Mon 28 Dec 09:00 EAT
    expect(addWorkingHours(new Date('2026-12-24T13:00:00Z'), 2, h).toISOString()).toBe('2026-12-28T06:00:00.000Z');
  });
  it('measures elapsed working hours', () => {
    expect(workingHoursBetween(new Date('2026-11-23T05:00:00Z'), new Date('2026-11-24T05:00:00Z'), none)).toBe(9);
    expect(workingHoursBetween(new Date('2026-11-21T05:00:00Z'), new Date('2026-11-22T20:00:00Z'), none)).toBe(0); // weekend
  });
});

describe('number series', () => {
  it('formats and increments per scope', async () => {
    const a = await db.transaction((t) => core.nextNumber(t, 'GRN', { DEPT: 'FIN', FY: '2026-27' }));
    const b = await db.transaction((t) => core.nextNumber(t, 'GRN', { DEPT: 'FIN', FY: '2026-27' }));
    const c = await db.transaction((t) => core.nextNumber(t, 'GRN', { DEPT: 'HEALTH', FY: '2026-27' }));
    expect(a).toMatch(/^GRN\/FIN\/2026-27\/\d{6}$/);
    expect(Number(b.split('/').pop())).toBe(Number(a.split('/').pop()) + 1);
    expect(c).toBe('GRN/HEALTH/2026-27/000001');
  });
  it('asset codes: sequence per class and year, not per department', async () => {
    // A year no other test registers assets in: test files share one database and
    // their order varies, so the current year's MV sequence may already be in use.
    const a = await db.transaction((t) => core.nextNumber(t, 'ASSET', { CLASS: 'MV', DEPT: 'HEALTH', YEAR: 2099 }));
    const b = await db.transaction((t) => core.nextNumber(t, 'ASSET', { CLASS: 'MV', DEPT: 'WATER', YEAR: 2099 }));
    expect(a).toBe('KSM-MV-HEALTH-2099-00001');
    expect(b).toBe('KSM-MV-WATER-2099-00002');
  });
  it('is gap-free: a rolled-back posting gives the number back', async () => {
    const first = await db.transaction((t) => core.nextNumber(t, 'REPORT', { YEAR: 2026 }));
    await expect(db.transaction(async (t) => { await core.nextNumber(t, 'REPORT', { YEAR: 2026 }); throw new Error('posting failed'); })).rejects.toThrow('posting failed');
    const second = await db.transaction((t) => core.nextNumber(t, 'REPORT', { YEAR: 2026 }));
    expect(Number(second.split('-').pop())).toBe(Number(first.split('-').pop()) + 1);
  });
  it('two concurrent postings never get the same number', async () => {
    const nums = await Promise.all(Array.from({ length: 8 }, () => db.transaction((t) => core.nextNumber(t, 'IMPORT', { YEAR: 2026 }))));
    expect(new Set(nums).size).toBe(8);
  });
});

describe('periods', () => {
  it('refuses posting into closed periods and lets only AMU post into soft-closed ones', async () => {
    const hamu = await ctxFor(DEMO.hamu);
    const facc = await ctxFor(DEMO.facc);
    await db.transaction((t) => core.createFinancialYear(t, hamu, 2040));
    const p = await db('core.period').where({ starts_on: '2040-08-01' }).first();
    await expect(core.assertPeriodOpen(db, '2040-08-15')).resolves.toBeTruthy();
    await db.transaction((t) => core.setPeriodStatus(t, hamu, p.id, 'soft_closed'));
    await expect(core.assertPeriodOpen(db, '2040-08-15')).rejects.toMatchObject({ code: 'PERIOD_CLOSED' });
    await expect(core.assertPeriodOpen(db, '2040-08-15', { isAmu: true })).resolves.toBeTruthy();
    // the person who soft-closed cannot also close; a second officer can
    await expect(db.transaction((t) => core.setPeriodStatus(t, hamu, p.id, 'closed'))).rejects.toMatchObject({ code: 'SOD_VIOLATION' });
    await db.transaction((t) => core.setPeriodStatus(t, facc, p.id, 'closed'));
    await expect(core.assertPeriodOpen(db, '2040-08-15', { isAmu: true })).rejects.toMatchObject({ code: 'PERIOD_CLOSED' });
    await expect(db.transaction((t) => core.setPeriodStatus(t, hamu, p.id, 'open'))).rejects.toMatchObject({ code: 'VALIDATION_ERROR' }); // reopen needs a reason
    await db.transaction((t) => core.setPeriodStatus(t, hamu, p.id, 'open', 'correction approved by Treasury'));
    await expect(core.assertPeriodOpen(db, '2040-08-15')).resolves.toBeTruthy();
  });
  it('refuses dates outside every financial year', async () => {
    await expect(core.assertPeriodOpen(db, '2099-01-01')).rejects.toMatchObject({ code: 'PERIOD_CLOSED' });
  });
  it('maps a date to its financial year code', () => {
    expect(core.fyCodeFor('2026-07-01')).toBe('2026-27');
    expect(core.fyCodeFor('2027-06-30')).toBe('2026-27');
    expect(core.fyCodeFor('2027-07-01')).toBe('2027-28');
  });
});

describe('organisation tree and code tables (API)', () => {
  it('seeds the 13 departments and 5 municipalities and the Main County Store', async () => {
    const a = await loginAs(DEMO.dasoHealth);
    const depts = await a.get('/api/v1/core/org?kind=department');
    const munis = await a.get('/api/v1/core/org?kind=municipality');
    const codes = (rows: { code: string }[]) => rows.map((r) => r.code);
    expect(codes(depts.body)).toEqual(expect.arrayContaining(['LANDS', 'AGRIC', 'CITY', 'CPSB', 'EDUC', 'INFRA', 'FIN', 'TRADE', 'HEALTH', 'SPORTS', 'WATER', 'PSCA', 'ATTY']));
    expect(codes(munis.body).sort()).toEqual(['AHERO', 'KATITO', 'KOMBEWA', 'MASENO', 'MUHORONI']);
    expect((await a.get('/api/v1/core/org?kind=store')).body.some((s: { is_main_store: boolean }) => s.is_main_store)).toBe(true);
  });
  it('enforces the hierarchy and only HAMU/AMUO may create units', async () => {
    const daso = await loginAs(DEMO.dasoHealth);
    expect((await daso.post('/api/v1/core/org').send({ kind: 'station', code: 'X1', name: 'Nope', parentId: null })).status).toBe(403);
    const amuo = await loginAs(DEMO.amuo);
    const health = (await amuo.get('/api/v1/core/org?kind=department')).body.find((d: { code: string }) => d.code === 'HEALTH');
    const bad = await amuo.post('/api/v1/core/org').send({ kind: 'room', code: 'R1', name: 'Room', parentId: health.id });
    expect(bad.status).toBe(400);
    const ok = await amuo.post('/api/v1/core/org').send({ kind: 'station', code: 'ST-1', name: 'Kisumu East Dispensary', parentId: health.id });
    expect(ok.status).toBe(201);
    const bld = await amuo.post('/api/v1/core/org').send({ kind: 'building', code: 'B-1', name: 'Block A', parentId: ok.body.id });
    expect(bld.status).toBe(201);
    expect(await core.owningDepartment(db, bld.body.id)).toBe(health.id);
    expect((await core.descendantIds(db, health.id)).includes(bld.body.id)).toBe(true);
    const dup = await amuo.post('/api/v1/core/org').send({ kind: 'station', code: 'st-1', name: 'Again', parentId: health.id });
    expect(dup.status).toBe(409);
  });
  it('code tables: values are versioned with optimistic locking', async () => {
    const hamu = await loginAs(DEMO.hamu);
    const classes = await hamu.get('/api/v1/core/codes/asset_class');
    expect(classes.body).toHaveLength(15);
    const created = await hamu.post('/api/v1/core/codes/condition').send({ code: 'salvage', name: 'Salvage' });
    expect(created.status).toBe(201);
    const ok = await hamu.patch(`/api/v1/core/codes/values/${created.body.id}`).send({ name: 'Salvageable', rowVersion: 1 });
    expect(ok.status).toBe(204);
    const stale = await hamu.patch(`/api/v1/core/codes/values/${created.body.id}`).send({ name: 'Again', rowVersion: 1 });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('VERSION_CONFLICT');
  });
  it('period close needs step-up', async () => {
    const hamu = await loginAs(DEMO.hamu);
    const periods = await hamu.get('/api/v1/core/periods');
    const r = await hamu.post(`/api/v1/core/periods/${periods.body[0].id}/status`).send({ status: 'soft_closed' });
    expect(r.status).toBe(401);
    await stepUp(hamu);
  });
});
