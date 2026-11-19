import { forbidden } from '../../platform/errors.js';
import type { Db, ScopeCtx } from '../../platform/db.js';
import type { AuthUser, ExtraGrant, RoleGrant } from '../../platform/context.js';
import type { RoleCode } from '../../contracts/roles.js';

/**
 * Permission engine. The role→permission matrix is DATA (iam.role_permissions) held in
 * an in-memory cache that is reloaded at startup and whenever the matrix changes, so
 * checks are synchronous and cheap. Three checks on every request (guide §4):
 * permission key, scope (department / store / own record), record state (done by the caller).
 */
let matrix = new Map<string, Set<string>>();

export async function loadMatrix(db: Db): Promise<void> {
  const rows = await db('iam.role_permissions').select('role_code', 'permission_key');
  const m = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!m.has(r.role_code)) m.set(r.role_code, new Set());
    m.get(r.role_code)!.add(r.permission_key);
  }
  matrix = m;
}

export function setMatrix(next: Record<string, string[]>): void {
  matrix = new Map(Object.entries(next).map(([r, ks]) => [r, new Set(ks)]));
}

export const roleHas = (role: RoleCode | string, key: string): boolean => matrix.get(role)?.has(key) ?? false;
export const keysForRole = (role: string): string[] => [...(matrix.get(role) ?? [])];

export interface ScopeQuery {
  departmentId?: string | null;
  storeId?: string | null;
  ownerId?: string | null;
}

function scopeMatches(scopeType: string, scopeIds: string[], userId: string, q?: ScopeQuery): boolean {
  switch (scopeType) {
    case 'county':
      return true;
    case 'none':
      return false;
    case 'department':
      return q?.departmentId ? scopeIds.includes(q.departmentId) : true;
    case 'store':
      return q?.storeId ? scopeIds.includes(q.storeId) : true;
    case 'own':
      return q?.ownerId ? q.ownerId === userId : true;
    default:
      return false;
  }
}

/** Does the user hold `key` in a scope that covers `q`? Without `q`, "in any scope". */
export function can(user: Pick<AuthUser, 'id' | 'grants' | 'extraGrants'>, key: string, q?: ScopeQuery): boolean {
  for (const g of user.grants) {
    if (roleHas(g.role, key) && scopeMatches(g.scopeType, g.scopeIds, user.id, q)) return true;
  }
  for (const g of user.extraGrants) {
    if (g.permissionKey === key && scopeMatches(g.scopeType, g.scopeIds, user.id, q)) return true;
  }
  return false;
}

export function assertCan(user: AuthUser, key: string, q?: ScopeQuery): void {
  if (!can(user, key, q)) throw forbidden(`Missing permission ${key}`);
}

export const hasAnyRole = (user: Pick<AuthUser, 'roles'>, ...roles: RoleCode[]): boolean =>
  roles.some((r) => user.roles.includes(r));

export interface DataScope {
  countyWide: boolean;
  departmentIds: string[];
  storeIds: string[];
  ownOnly: boolean;
  any: boolean;
}

/** The union of scopes under which the user holds `key`. Drives query filters. */
export function scopeFor(user: Pick<AuthUser, 'id' | 'grants' | 'extraGrants'>, key: string): DataScope {
  const s: DataScope = { countyWide: false, departmentIds: [], storeIds: [], ownOnly: false, any: false };
  const apply = (g: Pick<RoleGrant | ExtraGrant, 'scopeType' | 'scopeIds'>) => {
    s.any = true;
    if (g.scopeType === 'county') s.countyWide = true;
    else if (g.scopeType === 'department') s.departmentIds.push(...g.scopeIds);
    else if (g.scopeType === 'store') s.storeIds.push(...g.scopeIds);
    else if (g.scopeType === 'own') s.ownOnly = true;
  };
  for (const g of user.grants) if (roleHas(g.role, key)) apply(g);
  for (const g of user.extraGrants) if (g.permissionKey === key) apply(g);
  s.departmentIds = [...new Set(s.departmentIds)];
  s.storeIds = [...new Set(s.storeIds)];
  return s;
}

/** Session scope handed to PostgreSQL row-level security (see withScope). */
export function scopeCtxFor(user: AuthUser): ScopeCtx {
  const dept = new Set<string>();
  const store = new Set<string>();
  let countyWide = false;
  for (const g of user.grants) {
    if (g.scopeType === 'county' && g.role !== 'ICT') countyWide = true;
    if (g.scopeType === 'department') g.scopeIds.forEach((i) => dept.add(i));
    if (g.scopeType === 'store') g.scopeIds.forEach((i) => store.add(i));
  }
  return { userId: user.id, countyWide, departmentIds: [...dept], storeIds: [...store] };
}
