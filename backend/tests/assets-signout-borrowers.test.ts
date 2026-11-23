import { describe, it, expect, beforeAll } from 'vitest';
import { ctxFor, db, DEMO, deptId, prepare, userId } from './helpers.js';
import { createSignOut, getBorrower, getSignOut, listBorrowers, listSignOuts, returnSignOut } from '../src/modules/assets/assets.service.js';
import type { Ctx } from '../src/platform/context.js';

describe('assets: sign-out borrower search', () => {
  let hamu: Ctx;
  let dasoHealth: Ctx;
  let dasoWater: Ctx;
  let dskHealth: Ctx;
  let custId: string;
  let dasoWaterId: string;

  beforeAll(async () => {
    await prepare();
    hamu = await ctxFor(DEMO.hamu);
    dasoHealth = await ctxFor(DEMO.dasoHealth);
    dasoWater = await ctxFor(DEMO.dasoWater);
    custId = await userId(DEMO.cust);
    dasoWaterId = await userId(DEMO.dasoWater);

    // A departmental storekeeper scoped to the Health store (no demo account has this role).
    const health = await deptId('HEALTH');
    await db('core.org_unit').insert({ kind: 'store', code: 'HEALTHSTORE', name: 'Health Department Store', parent_id: health })
      .onConflict(['kind', 'code']).ignore();
    const store = (await db('core.org_unit').where({ kind: 'store', code: 'HEALTHSTORE' }).first('id')).id;
    const base = await ctxFor(DEMO.msk);
    dskHealth = { ...base, user: { ...base.user, grants: [{ role: 'DSK', scopeType: 'store', scopeIds: [store] }], extraGrants: [] } };
  });

  const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

  it('returns only id, name, job title and department', async () => {
    const rows = await listBorrowers(db, dasoHealth, {});
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(Object.keys(r).sort()).toEqual(['department_name', 'full_name', 'id', 'job_title']);
  });

  it('limits departmental creators to their own department', async () => {
    const health = ids(await listBorrowers(db, dasoHealth, {}));
    expect(health).toContain(custId);
    expect(health).not.toContain(dasoWaterId);
    const water = ids(await listBorrowers(db, dasoWater, {}));
    expect(water).toContain(dasoWaterId);
    expect(water).not.toContain(custId);
  });

  it('resolves a store-scoped storekeeper to the store\'s department', async () => {
    const rows = ids(await listBorrowers(db, dskHealth, {}));
    expect(rows).toContain(custId);
    expect(rows).not.toContain(dasoWaterId);
  });

  it('lets county-wide creators search everyone by name', async () => {
    const rows = await listBorrowers(db, hamu, { q: 'Faith' });
    expect(ids(rows)).toContain(custId);
    expect(rows.every((r) => /faith/i.test(r.full_name))).toBe(true);
  });

  it('hides out-of-scope people on lookup by id', async () => {
    await expect(getBorrower(db, dasoWater, custId)).rejects.toThrow(/Borrower/);
    expect((await getBorrower(db, dasoHealth, custId)).id).toBe(custId);
  });

  it('refuses a sign-out to someone outside the creator\'s scope', async () => {
    const input = { assetId: '00000000-0000-0000-0000-000000000000', borrowerId: custId, purpose: 'Field visit', expectedReturnDate: '2026-12-01' };
    await expect(db.transaction((trx) => createSignOut(trx, dasoWater, input))).rejects.toThrow(/borrower/i);
    // In scope, the borrower passes and the next check (the asset) is what fails.
    await expect(db.transaction((trx) => createSignOut(trx, dasoHealth, input))).rejects.toThrow(/Asset/);
  });

  describe('sign-out list, detail and return are scoped like the borrower search', () => {
    let healthSignOutId: string;

    beforeAll(async () => {
      const [asset] = await db('assets.asset').insert({
        asset_no: `SCOPE/ICT/${Date.now()}`, class_code: 'ICT', description: 'Scope test laptop',
        owner_unit_id: await deptId('HEALTH'), lifecycle_status: 'active',
      }).returning('id');
      const so = await db.transaction((trx) => createSignOut(trx, dasoHealth, {
        assetId: asset.id, borrowerId: custId, purpose: 'Scope test', expectedReturnDate: '2026-12-05',
      }));
      healthSignOutId = so.id;
    });

    it('hides another department\'s sign-out (and its borrower name) from the list', async () => {
      const water = await listSignOuts(db, dasoWater, { pageSize: 200 });
      expect(ids(water.data)).not.toContain(healthSignOutId);
      expect(water.data.some((r: { borrower_name: string }) => r.borrower_name === 'Faith Nyawira')).toBe(false);
    });

    it('shows it to its own department and to county-wide roles', async () => {
      const health = await listSignOuts(db, dasoHealth, { pageSize: 200 });
      const row = health.data.find((r: { id: string }) => r.id === healthSignOutId);
      expect(row?.borrower_id).toBe(custId);
      expect(ids((await listSignOuts(db, hamu, { pageSize: 200 })).data)).toContain(healthSignOutId);
    });

    it('scopes the total as well as the rows', async () => {
      const all = await listSignOuts(db, hamu, { pageSize: 200 });
      const water = await listSignOuts(db, dasoWater, { pageSize: 200 });
      expect(water.total).toBe(water.data.length);
      expect(water.total).toBeLessThan(all.total);
    });

    it('treats an out-of-scope sign-out as not found for detail and return', async () => {
      await expect(getSignOut(db, dasoWater, healthSignOutId)).rejects.toThrow(/Sign-out/);
      await expect(db.transaction((trx) => returnSignOut(trx, dasoWater, healthSignOutId, {}))).rejects.toThrow(/Sign-out/);
      expect((await getSignOut(db, dasoHealth, healthSignOutId)).id).toBe(healthSignOutId);
    });
  });

  it('lets database errors through instead of reporting them as an out-of-scope borrower', async () => {
    const input = { assetId: '00000000-0000-0000-0000-000000000000', borrowerId: 'not-a-uuid', purpose: 'Field visit', expectedReturnDate: '2026-12-01' };
    const err = await db.transaction((trx) => createSignOut(trx, dasoHealth, input)).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).not.toMatch(/Choose a borrower/);
  });
});
