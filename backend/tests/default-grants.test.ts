import { beforeAll, beforeEach, afterEach, describe, expect, it } from 'vitest';
import { GRANTS } from '../src/contracts/permissions.js';
import * as rbac from '../src/modules/iam/rbac.service.js';
import { ctxFor, db, DEMO, prepare } from './helpers.js';

/** A release that changes a default grant is proposed for review; the County's own edits are never overwritten. */
const KEY = 'core.org.create'; // default: HAMU, AMUO
const original = [...GRANTS[KEY]!];
const has = async (role: string) => !!(await db('iam.role_permissions').where({ role_code: role, permission_key: KEY }).first());
const forKey = (changes: { permissionKey: string }[]) => changes.filter((c) => c.permissionKey === KEY); // other test files may touch other keys

beforeAll(async () => { await prepare(); });

/** A known starting point: defaults remembered = shipped defaults, grants = defaults for KEY, no pending release requests. */
beforeEach(async () => {
  (GRANTS as Record<string, string[]>)[KEY] = [...original];
  await db('iam.permissions').update({ default_roles: db.raw('NULL') });
  await rbac.syncDefaultGrants(db); // baselines every key from GRANTS
  await db('iam.matrix_changes').where({ source: 'release', status: 'pending' }).update({ status: 'withdrawn' });
  await db('iam.role_permissions').where({ permission_key: KEY }).del();
  for (const r of original) await db('iam.role_permissions').insert({ role_code: r, permission_key: KEY });
});
/** Leave KEY as shipped: later test files (core.test) rely on AMUO holding it. */
afterEach(async () => {
  (GRANTS as Record<string, string[]>)[KEY] = [...original];
  await db.raw(`ALTER TABLE iam.matrix_changes DROP CONSTRAINT IF EXISTS zz_fail`);
  await db('iam.permissions').where({ key: KEY }).update({ default_roles: [...original].sort() });
  await db('iam.role_permissions').where({ permission_key: KEY }).del();
  for (const r of original) await db('iam.role_permissions').insert({ role_code: r, permission_key: KEY });
});

describe('syncDefaultGrants', () => {
  it('proposes nothing when the defaults did not change', async () => {
    expect(await rbac.syncDefaultGrants(db)).toBeNull();
  });

  it('the first sync on an existing database baselines from the SHIPPED defaults and does not touch the County\'s edits', async () => {
    await db('iam.role_permissions').where({ role_code: 'AMUO', permission_key: KEY }).del(); // the County revoked it
    await db('iam.role_permissions').insert({ role_code: 'DACO', permission_key: KEY }); // and added another
    await db('iam.permissions').where({ key: KEY }).update({ default_roles: db.raw('NULL') }); // as after the migration
    expect(await rbac.syncDefaultGrants(db)).toBeNull();
    expect((await db('iam.permissions').where({ key: KEY }).first()).default_roles.sort()).toEqual([...original].sort());
    expect(await has('AMUO')).toBe(false);
    expect(await has('DACO')).toBe(true);
  });

  it('a county edit that revokes a default is left alone', async () => {
    await db('iam.role_permissions').where({ role_code: 'AMUO', permission_key: KEY }).del();
    expect(await rbac.syncDefaultGrants(db)).toBeNull();
    expect(await has('AMUO')).toBe(false);
  });

  it('a default added by a release becomes ONE change request, applied only when a second officer approves it', async () => {
    await db('iam.permissions').where({ key: KEY }).update({ default_roles: ['HAMU'] }); // the previous release did not grant AMUO
    await db('iam.role_permissions').where({ role_code: 'AMUO', permission_key: KEY }).del();

    const id = await rbac.syncDefaultGrants(db);
    expect(id).toBeTruthy();
    const req = await db('iam.matrix_changes').where({ id }).first();
    expect(req).toMatchObject({ requested_by: null, source: 'release', status: 'pending' });
    expect(forKey(req.changes)).toEqual([{ role: 'AMUO', permissionKey: KEY, grant: true }]);
    expect(await has('AMUO')).toBe(false); // nothing changes until it is approved
    expect(await rbac.syncDefaultGrants(db)).toBeNull(); // not proposed twice

    await db.transaction(async (t) => rbac.decideMatrixChange(t, await ctxFor(DEMO.hamu), id!, 'approve', 'ok'));
    expect(await has('AMUO')).toBe(true);
    expect((await rbac.listMatrixChanges(db, 'approved')).find((c: { id: string }) => c.id === id)?.requested_by_name).toBe('Release update');
  });

  it('a default removed by a release is proposed as a revoke', async () => {
    await db('iam.permissions').where({ key: KEY }).update({ default_roles: ['HAMU', 'AMUO', 'DACO'] });
    await db('iam.role_permissions').insert({ role_code: 'DACO', permission_key: KEY });
    const id = await rbac.syncDefaultGrants(db);
    expect(forKey((await db('iam.matrix_changes').where({ id }).first()).changes)).toEqual([{ role: 'DACO', permissionKey: KEY, grant: false }]);
  });

  it('nothing is lost when raising the request fails: the new default is not marked as synced', async () => {
    await db('iam.permissions').where({ key: KEY }).update({ default_roles: ['HAMU'] });
    await db('iam.role_permissions').where({ role_code: 'AMUO', permission_key: KEY }).del();
    await db.raw(`ALTER TABLE iam.matrix_changes ADD CONSTRAINT zz_fail CHECK (false) NOT VALID`); // the insert will fail
    await expect(rbac.syncDefaultGrants(db)).rejects.toThrow();
    expect((await db('iam.permissions').where({ key: KEY }).first()).default_roles).toEqual(['HAMU']); // rolled back
    await db.raw(`ALTER TABLE iam.matrix_changes DROP CONSTRAINT zz_fail`);
    expect(await rbac.syncDefaultGrants(db)).toBeTruthy(); // so the next boot still raises it
  });

  it('a pending request is withdrawn when a later release undoes it, so approving it cannot apply a stale grant', async () => {
    await db('iam.permissions').where({ key: KEY }).update({ default_roles: ['HAMU'] });
    await db('iam.role_permissions').where({ role_code: 'AMUO', permission_key: KEY }).del();
    const id = await rbac.syncDefaultGrants(db); // release 1 adds AMUO
    expect(id).toBeTruthy();
    (GRANTS as Record<string, string[]>)[KEY] = ['HAMU']; // release 2 removes it again
    expect(await rbac.syncDefaultGrants(db)).toBeNull();
    expect((await db('iam.matrix_changes').where({ id }).first()).status).toBe('withdrawn');
    expect(await has('AMUO')).toBe(false);
  });

  it('a release change that breaks the safety rules is dropped, never proposed', async () => {
    (GRANTS as Record<string, string[]>)[KEY] = [...original, 'ICT']; // a mistake: a business permission for the ICT administrator
    expect(await rbac.syncDefaultGrants(db)).toBeNull(); // the only change is dropped, so there is nothing to review
    expect(await has('ICT')).toBe(false);
  });

  it('servers starting at the same time raise the request once', async () => {
    await db('iam.permissions').where({ key: KEY }).update({ default_roles: ['HAMU'] });
    await db('iam.role_permissions').where({ role_code: 'AMUO', permission_key: KEY }).del();
    const ids = await Promise.all([rbac.syncDefaultGrants(db), rbac.syncDefaultGrants(db), rbac.syncDefaultGrants(db)]);
    expect(ids.filter(Boolean)).toHaveLength(1);
    expect(Number((await db('iam.matrix_changes').where({ source: 'release', status: 'pending' }).count({ n: '*' }).first())?.n)).toBe(1);
  });
});
