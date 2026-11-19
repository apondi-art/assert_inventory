import type { Db } from '../../platform/db.js';
import { AppError, ErrorCode, badRequest, conflict, forbidden, invalidState, notFound } from '../../platform/errors.js';
import type { Ctx } from '../../platform/context.js';
import { ROLE_CODES, RoleCode, RoleInfo, ScopeType } from '../../contracts/roles.js';
import { SELF_GRANT_FORBIDDEN } from '../../contracts/permissions.js';
import { audit } from '../audit/audit.service.js';
import { notify, usersWithRoles } from '../notifications/notifications.service.js';
import { inviteUser } from './auth.service.js';
import { can, scopeFor } from './permissions.js';
import { resetMfa } from './mfa.js';
import { revokeUserSessions } from './sessions.js';

export interface RoleAssignment {
  role: RoleCode;
  scopeType?: ScopeType;
  scopeIds?: string[];
  validTo?: string | null;
}

/** Other modules register checks that block deactivation while the user still holds assets, sign-outs or imprest (exit clearance). */
type ExitCheck = (db: Db, userId: string) => Promise<string[]>;
const exitChecks: ExitCheck[] = [];
export const registerExitCheck = (fn: ExitCheck): void => void exitChecks.push(fn);

const userCols = [
  'u.id', 'u.email', 'u.full_name', 'u.phone', 'u.personal_no', 'u.job_title', 'u.status', 'u.mfa_enabled',
  'u.must_change_password', 'u.last_login_at', 'u.locked_until', 'u.home_unit_id', 'u.created_at', 'u.row_version',
];

interface NormalisedAssignment { role: RoleCode; scopeType: ScopeType; scopeIds: string[]; validTo: string | null }

function normaliseAssignments(items: RoleAssignment[], actor: Ctx): NormalisedAssignment[] {
  return items.map((a) => {
    if (!ROLE_CODES.includes(a.role)) throw badRequest(`Unknown role ${a.role}`);
    const def = RoleInfo[a.role];
    const scopeType = a.scopeType ?? def.defaultScope;
    const scopeIds = a.scopeIds ?? [];
    if ((scopeType === 'department' || scopeType === 'store') && scopeIds.length === 0) {
      throw badRequest(`${def.shortName} needs at least one ${scopeType} in scope`);
    }
    if (scopeType === 'county' && def.defaultScope !== 'county') {
      throw badRequest(`${def.shortName} cannot be county-wide`);
    }
    if (a.role === 'ICT' && actor.user.roles.includes('ICT') && !actor.user.roles.includes('HAMU')) {
      throw forbidden('ICT administrators cannot assign business roles');
    }
    return { role: a.role, scopeType, scopeIds: scopeType === 'county' || scopeType === 'none' || scopeType === 'own' ? [] : scopeIds, validTo: a.validTo ?? null };
  });
}

export async function listUsers(db: Db, ctx: Ctx, q: { q?: string; status?: string; role?: string; page: number; pageSize: number }) {
  const scope = scopeFor(ctx.user, 'iam.user.view');
  const base = db('iam.users as u').modify((qb) => {
    if (q.q) qb.where((w) => w.whereILike('u.full_name', `%${q.q}%`).orWhereILike('u.email', `%${q.q}%`).orWhereILike('u.personal_no', `%${q.q}%`));
    if (q.status) qb.where('u.status', q.status);
    if (q.role) qb.whereExists(db('iam.user_roles as r').whereRaw('r.user_id = u.id').where('r.role_code', q.role).whereNull('r.revoked_at'));
    if (!scope.countyWide) {
      // Departmental viewers see only users whose roles or home unit sit in their departments (and themselves).
      qb.where((w) => {
        w.where('u.id', ctx.user.id);
        if (scope.departmentIds.length) {
          w.orWhereIn('u.home_unit_id', scope.departmentIds).orWhereExists(
            db('iam.user_roles as r').whereRaw('r.user_id = u.id').whereNull('r.revoked_at').whereRaw('r.scope_ids && ?::uuid[]', [scope.departmentIds]),
          );
        }
      });
    }
  });
  const [{ count }] = (await base.clone().count({ count: '*' })) as { count: string }[];
  const rows = (await base.clone().select(userCols).orderBy('u.full_name').limit(q.pageSize).offset((q.page - 1) * q.pageSize)) as any[];
  const roles = rows.length
    ? await db('iam.user_roles').whereIn('user_id', rows.map((r) => r.id)).whereNull('revoked_at').select('user_id', 'role_code', 'scope_type', 'scope_ids')
    : [];
  const byUser = new Map<string, unknown[]>();
  for (const r of roles) (byUser.get(r.user_id) ?? byUser.set(r.user_id, []).get(r.user_id)!).push({ role: r.role_code, scopeType: r.scope_type, scopeIds: r.scope_ids });
  return { rows: rows.map((r) => ({ ...r, roles: byUser.get(r.id) ?? [] })), total: Number(count) };
}

export async function getUser(db: Db, ctx: Ctx, id: string) {
  const u = await db('iam.users as u').where('u.id', id).first(userCols);
  if (!u) throw notFound('User');
  const list = await listUsers(db, ctx, { page: 1, pageSize: 1, q: u.email });
  if (!list.rows.some((r) => r.id === id) && ctx.user.id !== id) throw notFound('User');
  const roles = await db('iam.user_roles').where({ user_id: id }).whereNull('revoked_at').select('id', 'role_code', 'scope_type', 'scope_ids', 'valid_from', 'valid_to');
  const grants = await db('iam.user_permission_grants').where({ user_id: id }).whereNull('revoked_at');
  return { ...u, roles, statutoryGrants: grants };
}

export async function createUser(
  db: Db,
  ctx: Ctx,
  input: { email: string; fullName: string; phone?: string; personalNo?: string; jobTitle?: string; homeUnitId?: string | null; roles: RoleAssignment[] },
) {
  const roles = normaliseAssignments(input.roles, ctx);
  const [u] = await db('iam.users')
    .insert({ email: input.email, full_name: input.fullName, phone: input.phone ?? null, personal_no: input.personalNo ?? null, job_title: input.jobTitle ?? null, home_unit_id: input.homeUnitId ?? null, status: 'pending', created_by: ctx.user.id })
    .returning('*');
  for (const r of roles) {
    await db('iam.user_roles').insert({ user_id: u.id, role_code: r.role, scope_type: r.scopeType, scope_ids: r.scopeIds, valid_to: r.validTo, granted_by: ctx.user.id });
  }
  const token = await inviteUser(db, u.id, ctx.user.id);
  await audit(db, ctx, { action: 'create', objectType: 'user', objectId: u.id, after: { email: u.email, roles } });
  return { id: u.id as string, invitationToken: token };
}

export async function updateUser(db: Db, ctx: Ctx, id: string, patch: { fullName?: string; phone?: string | null; personalNo?: string | null; jobTitle?: string | null; homeUnitId?: string | null; rowVersion: number }) {
  const before = await db('iam.users').where({ id }).first();
  if (!before) throw notFound('User');
  const n = await db('iam.users').where({ id, row_version: patch.rowVersion }).update({
    full_name: patch.fullName ?? before.full_name,
    phone: patch.phone === undefined ? before.phone : patch.phone,
    personal_no: patch.personalNo === undefined ? before.personal_no : patch.personalNo,
    job_title: patch.jobTitle === undefined ? before.job_title : patch.jobTitle,
    home_unit_id: patch.homeUnitId === undefined ? before.home_unit_id : patch.homeUnitId,
    updated_by: ctx.user.id,
    row_version: db.raw('row_version + 1'),
  });
  if (n === 0) throw new AppError(409, 'This user was changed by someone else. Refresh and try again.', ErrorCode.VERSION_CONFLICT);
  await audit(db, ctx, { action: 'update', objectType: 'user', objectId: id, before: { fullName: before.full_name, phone: before.phone, jobTitle: before.job_title }, after: patch });
}

/** Replace the user's role set. Revokes removed roles (never deletes) and logs before/after. */
export async function setUserRoles(db: Db, ctx: Ctx, userId: string, items: RoleAssignment[], reason: string) {
  const target = await db('iam.users').where({ id: userId }).first();
  if (!target) throw notFound('User');
  const next = normaliseAssignments(items, ctx);
  if (userId === ctx.user.id && next.some((r) => r.role === 'HAMU') === false && ctx.user.roles.includes('HAMU')) {
    throw forbidden('You cannot remove your own Head of AMU role');
  }
  const current = await db('iam.user_roles').where({ user_id: userId }).whereNull('revoked_at');
  const key = (r: { role: string; scopeType: string; scopeIds: string[] }) => `${r.role}|${r.scopeType}|${[...r.scopeIds].sort().join(',')}`;
  const nextKeys = new Map(next.map((r) => [key(r), r]));
  const currentKeys = new Map(current.map((r) => [key({ role: r.role_code, scopeType: r.scope_type, scopeIds: r.scope_ids ?? [] }), r]));
  for (const [k, row] of currentKeys) {
    if (!nextKeys.has(k)) await db('iam.user_roles').where({ id: row.id }).update({ revoked_at: db.fn.now(), revoked_by: ctx.user.id });
  }
  for (const [k, r] of nextKeys) {
    if (!currentKeys.has(k)) await db('iam.user_roles').insert({ user_id: userId, role_code: r.role, scope_type: r.scopeType, scope_ids: r.scopeIds, valid_to: r.validTo, granted_by: ctx.user.id });
  }
  await revokeUserSessions(db, userId, 'role change');
  await audit(db, ctx, {
    action: 'configure', objectType: 'user_roles', objectId: userId, reason,
    before: current.map((r) => ({ role: r.role_code, scopeType: r.scope_type, scopeIds: r.scope_ids })),
    after: next,
  });
}

export async function deactivateUser(db: Db, ctx: Ctx, id: string, reason: string) {
  const u = await db('iam.users').where({ id }).first();
  if (!u) throw notFound('User');
  if (id === ctx.user.id) throw forbidden('You cannot deactivate yourself');
  const blockers = (await Promise.all(exitChecks.map((c) => c(db, id)))).flat();
  if (blockers.length) {
    throw new AppError(409, 'Exit clearance incomplete: this user still holds assets, sign-outs or imprest', ErrorCode.INVALID_STATE, blockers.map((b) => ({ field: 'clearance', message: b })));
  }
  await db('iam.users').where({ id }).update({ status: 'deactivated', deactivated_at: db.fn.now(), deactivated_reason: reason });
  await revokeUserSessions(db, id, 'deactivated');
  await audit(db, ctx, { action: 'configure', objectType: 'user', objectId: id, reason, before: { status: u.status }, after: { status: 'deactivated' } });
}

export async function reactivateUser(db: Db, ctx: Ctx, id: string, reason: string) {
  const u = await db('iam.users').where({ id }).first();
  if (!u) throw notFound('User');
  if (u.status !== 'deactivated') throw invalidState('User is not deactivated');
  await db('iam.users').where({ id }).update({ status: u.password_hash ? 'active' : 'pending', deactivated_at: null, deactivated_reason: null, failed_attempts: 0, locked_until: null });
  await audit(db, ctx, { action: 'configure', objectType: 'user', objectId: id, reason, before: { status: 'deactivated' }, after: { status: 'active' } });
}

export async function unlockUser(db: Db, ctx: Ctx, id: string) {
  await db('iam.users').where({ id }).update({ failed_attempts: 0, locked_until: null });
  await audit(db, ctx, { action: 'unlock', objectType: 'user', objectId: id });
}

export async function resetUserMfa(db: Db, ctx: Ctx, id: string, reason: string) {
  await resetMfa(db, id);
  await revokeUserSessions(db, id, 'MFA reset');
  await audit(db, ctx, { action: 'mfa', objectType: 'user', objectId: id, reason: `MFA reset: ${reason}` });
}

export async function resendInvite(db: Db, ctx: Ctx, id: string) {
  const u = await db('iam.users').where({ id }).first();
  if (!u) throw notFound('User');
  if (u.status !== 'pending') throw invalidState('Only pending accounts can be re-invited');
  const token = await inviteUser(db, id, ctx.user.id);
  await audit(db, ctx, { action: 'update', objectType: 'user', objectId: id, reason: 'invitation resent' });
  return token;
}

/** Statutory approvals are assigned to a named user with a legal basis, never granted to HAMU by themself. */
export async function grantStatutory(db: Db, ctx: Ctx, userId: string, input: { permissionKey: string; legalBasis: string; scopeType?: ScopeType; scopeIds?: string[] }) {
  if (!SELF_GRANT_FORBIDDEN.has(input.permissionKey)) throw badRequest('Only statutory permission keys can be assigned to a named user');
  if (userId === ctx.user.id) throw forbidden('You cannot grant a statutory approval to yourself');
  const target = await db('iam.users').where({ id: userId, status: 'active' }).first();
  if (!target) throw notFound('Active user');
  const [g] = await db('iam.user_permission_grants').insert({
    user_id: userId, permission_key: input.permissionKey, legal_basis: input.legalBasis, granted_by: ctx.user.id,
    scope_type: input.scopeType ?? 'county', scope_ids: input.scopeIds ?? [],
  }).returning('id');
  await audit(db, ctx, { action: 'configure', objectType: 'statutory_grant', objectId: g.id, reason: input.legalBasis, after: { userId, ...input } });
  return g.id as string;
}

export async function revokeStatutory(db: Db, ctx: Ctx, grantId: string) {
  const n = await db('iam.user_permission_grants').where({ id: grantId }).whereNull('revoked_at').update({ revoked_at: db.fn.now() });
  if (!n) throw notFound('Grant');
  await audit(db, ctx, { action: 'revoke', objectType: 'statutory_grant', objectId: grantId });
}

// ── account requests: department asks, HAMU approves ──
export async function requestAccount(db: Db, ctx: Ctx, input: { email: string; fullName: string; phone?: string; personalNo?: string; jobTitle?: string; unitId?: string; requestedRoles: RoleAssignment[]; justification: string }) {
  if (input.unitId) {
    const dept = scopeFor(ctx.user, 'iam.user.request');
    if (!dept.countyWide && !dept.departmentIds.includes(input.unitId)) throw forbidden('You can only request accounts for your own department');
  }
  const existing = await db('iam.users').where({ email: input.email }).first();
  if (existing) throw conflict('An account with this email already exists');
  const [r] = await db('iam.account_requests').insert({
    requested_by: ctx.user.id, email: input.email, full_name: input.fullName, phone: input.phone ?? null, personal_no: input.personalNo ?? null,
    job_title: input.jobTitle ?? null, unit_id: input.unitId ?? null, requested_roles: JSON.stringify(input.requestedRoles), justification: input.justification,
  }).returning('id');
  await audit(db, ctx, { action: 'create', objectType: 'account_request', objectId: r.id, after: { email: input.email } });
  await notify(db, { userIds: await usersWithRoles(db, ['HAMU']), eventType: 'account_request_pending', vars: { actor: ctx.user.fullName, name: input.fullName, email: input.email }, link: '/admin/users/requests' });
  return r.id as string;
}

export async function listAccountRequests(db: Db, ctx: Ctx, status?: string) {
  return db('iam.account_requests as r').join('iam.users as u', 'u.id', 'r.requested_by')
    .modify((q) => { if (status) q.where('r.status', status); if (!can(ctx.user, 'iam.user.create')) q.where('r.requested_by', ctx.user.id); })
    .select('r.*', 'u.full_name as requested_by_name').orderBy('r.created_at', 'desc').limit(200);
}

export async function decideAccountRequest(db: Db, ctx: Ctx, id: string, decision: 'approve' | 'reject', comment: string | undefined, roles?: RoleAssignment[]) {
  const r = await db('iam.account_requests').where({ id }).first();
  if (!r) throw notFound('Request');
  if (r.status !== 'pending') throw invalidState('This request was already decided');
  if (decision === 'reject') {
    await db('iam.account_requests').where({ id }).update({ status: 'rejected', reviewed_by: ctx.user.id, reviewed_at: db.fn.now(), review_comment: comment ?? null });
    await audit(db, ctx, { action: 'reject', objectType: 'account_request', objectId: id, reason: comment });
    return null;
  }
  const created = await createUser(db, ctx, { email: r.email, fullName: r.full_name, phone: r.phone ?? undefined, personalNo: r.personal_no ?? undefined, jobTitle: r.job_title ?? undefined, homeUnitId: r.unit_id, roles: roles ?? (r.requested_roles as RoleAssignment[]) });
  await db('iam.account_requests').where({ id }).update({ status: 'approved', reviewed_by: ctx.user.id, reviewed_at: db.fn.now(), review_comment: comment ?? null, created_user_id: created.id });
  await audit(db, ctx, { action: 'approve', objectType: 'account_request', objectId: id, reason: comment });
  return created;
}
