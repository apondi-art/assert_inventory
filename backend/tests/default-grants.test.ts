import { beforeAll, describe, expect, it } from 'vitest';
import * as rbac from '../src/modules/iam/rbac.service.js';
import { ctxFor, db, DEMO, prepare } from './helpers.js';

/** A release that changes a default grant is proposed for review; the County's own edits are never overwritten. */
const KEY = 'core.org.create'; // default: HAMU, AMUO
const has = async (role: string) => !!(await db('iam.role_permissions').where({ role_code: role, permission_key: KEY }).first());

beforeAll(async () => { await prepare(); });

describe('syncDefaultGrants', () => {
  it('proposes nothing when the defaults did not change', async () => {
    expect(await rbac.syncDefaultGrants(db)).toBeNull();
  });

  it('a county edit that revokes a default is left alone', async () => {
    await db('iam.role_permissions').where({ role_code: 'AMUO', permission_key: KEY }).del(); // the County removed it
    expect(await rbac.syncDefaultGrants(db)).toBeNull(); // default unchanged, so no proposal and no re-grant
    expect(await has('AMUO')).toBe(false);
    await db('iam.role_permissions').insert({ role_code: 'AMUO', permission_key: KEY }); // restore
  });

  it('a default added by a release becomes ONE change request, applied only when a second officer approves it', async () => {
    // pretend the previous release did not grant AMUO, and this database does not have it either
    await db('iam.permissions').where({ key: KEY }).update({ default_roles: ['HAMU'] });
    await db('iam.role_permissions').where({ role_code: 'AMUO', permission_key: KEY }).del();

    const id = await rbac.syncDefaultGrants(db);
    expect(id).toBeTruthy();
    const req = await db('iam.matrix_changes').where({ id }).first();
    expect(req).toMatchObject({ requested_by: null, source: 'release', status: 'pending' });
    expect(req.changes).toEqual([{ role: 'AMUO', permissionKey: KEY, grant: true }]);
    expect(await has('AMUO')).toBe(false); // nothing changes until it is approved

    expect(await rbac.syncDefaultGrants(db)).toBeNull(); // not proposed twice

    await db.transaction(async (t) => rbac.decideMatrixChange(t, await ctxFor(DEMO.hamu), id!, 'approve', 'ok'));
    expect(await has('AMUO')).toBe(true);
    const listed = await rbac.listMatrixChanges(db, 'approved');
    expect(listed.find((c: { id: string }) => c.id === id)?.requested_by_name).toBe('Release update');
  });

  it('a default removed by a release is proposed as a revoke', async () => {
    await db('iam.permissions').where({ key: KEY }).update({ default_roles: ['HAMU', 'AMUO', 'DACO'] });
    await db('iam.role_permissions').insert({ role_code: 'DACO', permission_key: KEY }).onConflict(['role_code', 'permission_key']).ignore();
    const id = await rbac.syncDefaultGrants(db);
    expect((await db('iam.matrix_changes').where({ id }).first()).changes).toEqual([{ role: 'DACO', permissionKey: KEY, grant: false }]);
    await db('iam.matrix_changes').where({ id }).update({ status: 'rejected' });
    await db('iam.role_permissions').where({ role_code: 'DACO', permission_key: KEY }).del();
  });
});
