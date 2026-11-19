import type { Db } from '../../platform/db.js';
import type { AuthUser, ExtraGrant, RoleGrant } from '../../platform/context.js';
import type { RoleCode } from '../../contracts/roles.js';

/** Load a user with active role grants, active delegations (borrowed grants) and named statutory grants. */
export async function loadAuthUser(db: Db, userId: string): Promise<AuthUser | null> {
  const u = await db('iam.users').where({ id: userId }).first();
  if (!u) return null;

  const roleRows = await db('iam.user_roles')
    .where({ user_id: userId })
    .whereNull('revoked_at')
    .andWhere('valid_from', '<=', db.raw('current_date'))
    .andWhere((q) => q.whereNull('valid_to').orWhere('valid_to', '>=', db.raw('current_date')));

  const grants: RoleGrant[] = roleRows.map((r) => ({
    role: r.role_code as RoleCode,
    scopeType: r.scope_type,
    scopeIds: r.scope_ids ?? [],
  }));

  // Active, approved delegations: the delegate borrows the delegator's grants for that role.
  const dels = await db('iam.delegations as d')
    .join('iam.users as f', 'f.id', 'd.from_user_id')
    .where('d.to_user_id', userId)
    .andWhere('d.status', 'approved')
    .andWhere('d.starts_at', '<=', db.fn.now())
    .andWhere('d.ends_at', '>', db.fn.now())
    .andWhere('f.status', 'active')
    .select('d.from_user_id', 'd.role_code', 'f.full_name');
  for (const d of dels) {
    const src = await db('iam.user_roles')
      .where({ user_id: d.from_user_id, role_code: d.role_code })
      .whereNull('revoked_at');
    for (const r of src) {
      grants.push({
        role: r.role_code as RoleCode,
        scopeType: r.scope_type,
        scopeIds: r.scope_ids ?? [],
        actingFor: d.from_user_id,
        actingForName: d.full_name,
      });
    }
  }

  const extraRows = await db('iam.user_permission_grants').where({ user_id: userId }).whereNull('revoked_at');
  const extraGrants: ExtraGrant[] = extraRows.map((r) => ({
    permissionKey: r.permission_key,
    scopeType: r.scope_type,
    scopeIds: r.scope_ids ?? [],
  }));

  const roles = [...new Set(grants.map((g) => g.role))];
  const deptIds = grants.filter((g) => g.scopeType === 'department').flatMap((g) => g.scopeIds);
  const storeIds = grants.filter((g) => g.scopeType === 'store').flatMap((g) => g.scopeIds);

  return {
    id: u.id,
    email: u.email,
    fullName: u.full_name,
    status: u.status,
    mfaEnabled: u.mfa_enabled,
    mustChangePassword: u.must_change_password,
    homeUnitId: u.home_unit_id,
    grants,
    extraGrants,
    roles,
    department_id: deptIds[0],
    store_ids: storeIds.length ? [...new Set(storeIds)] : undefined,
  };
}
