import type { Db } from '../../platform/db.js';
import { logger } from '../../platform/logger.js';
import { badRequest, forbidden, invalidState, notFound, sodViolation } from '../../platform/errors.js';
import type { Ctx } from '../../platform/context.js';
import { ROLE_CODES, RoleInfo } from '../../contracts/roles.js';
import { GRANTS, SELF_GRANT_FORBIDDEN, describePermission } from '../../contracts/permissions.js';
import { audit, recordAudit } from '../audit/audit.service.js';
import { notify, usersWithRoles } from '../notifications/notifications.service.js';
import { loadMatrix } from './permissions.js';

export async function listRoles(db: Db) {
  const rows = await db('iam.roles').orderBy('code');
  const counts = (await db('iam.role_permissions').select('role_code').count({ n: '*' }).groupBy('role_code')) as any[];
  const users = (await db('iam.user_roles as r').join('iam.users as u', 'u.id', 'r.user_id').whereNull('r.revoked_at').where('u.status', 'active').select('r.role_code').count({ n: '*' }).groupBy('r.role_code')) as any[];
  const cm = new Map(counts.map((c) => [c.role_code as string, Number(c.n)]));
  const um = new Map(users.map((c) => [c.role_code as string, Number(c.n)]));
  return rows.map((r) => ({ code: r.code, name: r.name, shortName: r.short_name, defaultScope: r.default_scope, scope: r.scope_text, description: r.description, permissionCount: cm.get(r.code) ?? 0, userCount: um.get(r.code) ?? 0 }));
}

/** Everything the permissions screen needs: roles with names, permissions with plain-language wording, and the grants. */
export async function getMatrix(db: Db) {
  const perms = await db('iam.permissions').orderBy(['sort_order', 'group_label', 'object', 'key']);
  const grants = await db('iam.role_permissions').select('role_code', 'permission_key');
  const byRole: Record<string, string[]> = Object.fromEntries(ROLE_CODES.map((r) => [r, []]));
  for (const g of grants) byRole[g.role_code]?.push(g.permission_key);
  const roles = await listRoles(db);
  return {
    roles: ROLE_CODES.map((c) => { const r = roles.find((x) => x.code === c)!; return { code: c, shortName: r.shortName, name: r.name, description: r.description, scope: r.scope, userCount: r.userCount, permissionCount: r.permissionCount }; }),
    permissions: perms.map((p) => ({ key: p.key, module: p.module, object: p.object, action: p.action, statutory: p.statutory, label: p.label ?? p.key, description: p.description ?? '', group: p.group_label ?? 'Other' })),
    grants: byRole,
  };
}

/** Wording edits (not rights): no second approver needed, but every edit is audited. */
export async function updatePermissionWording(db: Db, ctx: Ctx, key: string, input: { label?: string; description?: string; group?: string }) {
  const before = await db('iam.permissions').where({ key }).first();
  if (!before) throw notFound('Permission');
  await db('iam.permissions').where({ key }).update({
    label: input.label ?? before.label, description: input.description ?? before.description, group_label: input.group ?? before.group_label,
  });
  await audit(db, ctx, { action: 'configure', objectType: 'permission_wording', objectId: key, before: { label: before.label, description: before.description, group: before.group_label }, after: input });
}

export async function updateRoleWording(db: Db, ctx: Ctx, code: string, input: { name?: string; shortName?: string; description?: string }) {
  const before = await db('iam.roles').where({ code }).first();
  if (!before) throw notFound('Role');
  await db('iam.roles').where({ code }).update({ name: input.name ?? before.name, short_name: input.shortName ?? before.short_name, description: input.description ?? before.description });
  await audit(db, ctx, { action: 'configure', objectType: 'role_wording', objectId: code, before: { name: before.name, shortName: before.short_name, description: before.description }, after: input });
}

export interface MatrixChange {
  role: string;
  permissionKey: string;
  grant: boolean;
}

/** Technical permissions an ICT administrator may hold; anything else would be a business permission. */
const ICT_ALLOWED = new Set(['audit.technical.view', 'iam.user.reset_mfa', 'iam.session.view', 'iam.session.revoke', 'system.health.view', 'system.backup.view', 'system.config.configure', 'core.org.view', 'core.code_table.view', 'iam.user.view', 'iam.role.view']);

/** The rules every matrix change must satisfy, whoever proposes it (a person or a release). Throws when it must not be applied. */
export function assertChangeAllowed(c: MatrixChange, knownKeys: Set<string>): void {
  if (!ROLE_CODES.includes(c.role as never)) throw badRequest(`Unknown role ${c.role}`);
  if (!knownKeys.has(c.permissionKey)) throw badRequest(`Unknown permission ${c.permissionKey}`);
  if (c.grant && SELF_GRANT_FORBIDDEN.has(c.permissionKey) && c.role === 'HAMU') {
    throw forbidden(`${c.permissionKey} is a statutory approval and cannot be granted to the Head of AMU role; assign it to a named officer instead`);
  }
  if (c.grant && c.role === 'ICT' && !ICT_ALLOWED.has(c.permissionKey)) {
    throw forbidden('ICT administrators are technical only: they cannot be granted business permissions');
  }
}

export async function proposeMatrixChange(db: Db, ctx: Ctx, changes: MatrixChange[], reason: string) {
  if (!changes.length) throw badRequest('No changes proposed');
  const keys = new Set((await db('iam.permissions').select('key')).map((r) => r.key as string));
  for (const c of changes) assertChangeAllowed(c, keys);
  const [row] = await db('iam.matrix_changes').insert({ requested_by: ctx.user.id, changes: JSON.stringify(changes), reason }).returning('id');
  await audit(db, ctx, { action: 'configure', objectType: 'matrix_change', objectId: row.id, reason, after: changes });
  const reviewers = (await usersWithRoles(db, ['HAMU', 'AMUO'])).filter((id) => id !== ctx.user.id);
  await notify(db, { userIds: reviewers, eventType: 'matrix_change_pending', vars: { actor: ctx.user.fullName }, link: '/admin/permissions' });
  return row.id as string;
}

export async function listMatrixChanges(db: Db, status?: string) {
  return db('iam.matrix_changes as m').leftJoin('iam.users as u', 'u.id', 'm.requested_by')
    .modify((q) => status && q.where('m.status', status))
    .select('m.*', db.raw(`COALESCE(u.full_name, 'Release update') as requested_by_name`)).orderBy('m.created_at', 'desc').limit(100);
}

/**
 * The default grants in `contracts/permissions.ts` only reach a NEW database or a NEW permission key. When a release
 * changes the default for a key that already exists, compare the new default with the one last synced and raise ONE
 * change request for the Head of AMU and AMU Officer to review: the County's own edits are never overwritten.
 * A key with no remembered default (an existing database) is simply baselined from the shipped defaults; nothing is proposed.
 *
 * It runs as ONE transaction under an advisory lock: the remembered defaults, the request and its audit event are
 * written together or not at all, and servers starting at the same time cannot raise the same request twice.
 * Returns the id of the request, or null when nothing needs reviewing.
 */
export async function syncDefaultGrants(db: Db): Promise<string | null> {
  const created = await db.transaction(async (trx) => {
    await trx.raw('SELECT pg_advisory_xact_lock(?, ?)', [7402, 1]);
    const known = await trx('iam.permissions').select('key', 'default_roles');
    const knownKeys = new Set(known.map((p) => p.key as string));
    const grants = await trx('iam.role_permissions').select('role_code', 'permission_key');
    const has = new Set(grants.map((g) => `${g.role_code}|${g.permission_key}`));

    // A request still pending from an earlier release may contradict today's defaults (a later release undid it):
    // drop those changes, and withdraw the request when nothing is left, so approving it can never apply a stale grant.
    for (const pending of await trx('iam.matrix_changes').where({ source: 'release', status: 'pending' }).forUpdate()) {
      const kept = (pending.changes as MatrixChange[]).filter((c) => { const d = GRANTS[c.permissionKey]; return d !== undefined && (d as string[]).includes(c.role) === c.grant; });
      if (kept.length === (pending.changes as MatrixChange[]).length) continue;
      if (kept.length) await trx('iam.matrix_changes').where({ id: pending.id }).update({ changes: JSON.stringify(kept) });
      else await trx('iam.matrix_changes').where({ id: pending.id }).update({ status: 'withdrawn', review_comment: 'Superseded: a later release changed these defaults again.' });
    }

    const changes: MatrixChange[] = [];
    for (const p of known) {
      const next = GRANTS[p.key as string];
      if (!next) continue; // a key this release no longer lists keeps its grants (see SECURITY.md)
      const prev: string[] | null = p.default_roles;
      const sorted = [...next].sort();
      if (prev === null) { await trx('iam.permissions').where({ key: p.key }).update({ default_roles: sorted }); continue; }
      const proposed: MatrixChange[] = [
        ...next.filter((r) => !prev.includes(r) && !has.has(`${r}|${p.key}`)).map((role) => ({ role, permissionKey: p.key as string, grant: true })),
        ...prev.filter((r) => !(next as string[]).includes(r) && has.has(`${r}|${p.key}`)).map((role) => ({ role, permissionKey: p.key as string, grant: false })),
      ];
      for (const c of proposed) {
        // the same rules as a person proposing it: a mistake in GRANTS is dropped, never granted
        try { assertChangeAllowed(c, knownKeys); changes.push(c); } catch (err) { logger.warn({ change: c, err: (err as Error).message }, 'release default change skipped'); }
      }
      if (JSON.stringify([...prev].sort()) !== JSON.stringify(sorted)) await trx('iam.permissions').where({ key: p.key }).update({ default_roles: sorted });
    }
    if (!changes.length) return null;
    const reason = `The default permissions changed in this release (${changes.length} change${changes.length === 1 ? '' : 's'}). Approve to apply them; reject to keep your current setup.`;
    const [row] = await trx('iam.matrix_changes').insert({ requested_by: null, source: 'release', changes: JSON.stringify(changes), reason }).returning('id');
    await recordAudit(trx, { userId: null }, { action: 'configure', objectType: 'matrix_change', objectId: row.id, reason, after: changes });
    return row.id as string;
  });
  if (created) {
    // after the commit: a mail or template problem must not undo the request
    try { await notify(db, { userIds: await usersWithRoles(db, ['HAMU', 'AMUO']), eventType: 'matrix_change_pending', vars: { actor: 'A new release' }, link: '/admin/permissions' }); }
    catch (err) { logger.warn({ err: (err as Error).message }, 'release change request raised, notification failed'); }
  }
  return created;
}

/** A second HAMU/AMUO reviews; the requester can never approve their own change. */
export async function decideMatrixChange(db: Db, ctx: Ctx, id: string, decision: 'approve' | 'reject', comment?: string) {
  const m = await db('iam.matrix_changes').where({ id }).forUpdate().first();
  if (!m) throw notFound('Change request');
  if (m.status !== 'pending') throw invalidState('This change was already decided');
  if (m.requested_by === ctx.user.id) throw sodViolation('You cannot approve a permission change you proposed');
  if (decision === 'reject') {
    await db('iam.matrix_changes').where({ id }).update({ status: 'rejected', reviewed_by: ctx.user.id, reviewed_at: db.fn.now(), review_comment: comment ?? null });
    await audit(db, ctx, { action: 'reject', objectType: 'matrix_change', objectId: id, reason: comment });
    return;
  }
  const changes = m.changes as MatrixChange[];
  const knownKeys = new Set((await db('iam.permissions').select('key')).map((r) => r.key as string));
  for (const c of changes) assertChangeAllowed(c, knownKeys);
  for (const c of changes) {
    if (c.grant) await db('iam.role_permissions').insert({ role_code: c.role, permission_key: c.permissionKey }).onConflict(['role_code', 'permission_key']).ignore();
    else await db('iam.role_permissions').where({ role_code: c.role, permission_key: c.permissionKey }).del();
  }
  await db('iam.matrix_changes').where({ id }).update({ status: 'approved', reviewed_by: ctx.user.id, reviewed_at: db.fn.now(), review_comment: comment ?? null });
  await audit(db, ctx, { action: 'approve', objectType: 'matrix_change', objectId: id, reason: comment, after: changes });
  await loadMatrix(db);
}

export async function withdrawMatrixChange(db: Db, ctx: Ctx, id: string) {
  const n = await db('iam.matrix_changes').where({ id, requested_by: ctx.user.id, status: 'pending' }).update({ status: 'withdrawn' });
  if (!n) throw notFound('Pending change request of yours');
  await audit(db, ctx, { action: 'update', objectType: 'matrix_change', objectId: id, reason: 'withdrawn' });
}

/** Role code → current display names (admins can rename roles). Any signed-in user may read them. */
export async function roleNames(db: Db) {
  return (await db('iam.roles').orderBy('name').select('code', 'name', 'short_name', 'default_scope')).map((r) => ({ code: r.code, name: r.name, shortName: r.short_name, defaultScope: r.default_scope }));
}

/** Who actually holds each role right now (for the workflow diagram): people with the department or store they cover. */
export async function roleHolders(db: Db) {
  const rows = await db('iam.user_roles as r').join('iam.users as u', 'u.id', 'r.user_id').where('u.status', 'active').whereNull('r.revoked_at')
    .select('r.role_code', 'r.scope_type', 'r.scope_ids', 'u.id', 'u.full_name', 'u.job_title') as any[];
  const unitIds = [...new Set(rows.flatMap((r) => (r.scope_ids ?? []) as string[]))];
  const units = unitIds.length ? await db('core.org_unit').whereIn('id', unitIds).select('id', 'name') : [];
  const unitName = new Map(units.map((u) => [u.id as string, u.name as string]));
  const out: Record<string, { id: string; name: string; title: string | null; scope: string }[]> = {};
  for (const r of rows) {
    const scope = r.scope_type === 'county' ? 'County-wide' : r.scope_type === 'own' ? 'Own assets' : ((r.scope_ids ?? []) as string[]).map((i) => unitName.get(i) ?? '').filter(Boolean).join(', ') || r.scope_type;
    (out[r.role_code] ??= []).push({ id: r.id, name: r.full_name, title: r.job_title, scope });
  }
  for (const k of Object.keys(out)) out[k]!.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

// ── delegation ──
const MAX_DELEGATION_DAYS = 90;
export async function createDelegation(db: Db, ctx: Ctx, input: { toUserId: string; roleCode: string; startsAt: string; endsAt: string; reason: string }) {
  const from = ctx.user.id;
  if (input.toUserId === from) throw badRequest('You cannot delegate to yourself');
  const holds = ctx.user.grants.some((g) => g.role === input.roleCode && !g.actingFor);
  if (!holds) throw forbidden('You can only delegate a role you hold yourself');
  const to = await db('iam.users').where({ id: input.toUserId, status: 'active' }).first();
  if (!to) throw notFound('Delegate');
  const s = new Date(input.startsAt);
  const e = new Date(input.endsAt);
  if (!(e > s)) throw badRequest('End must be after start');
  if ((e.getTime() - s.getTime()) / 86400_000 > MAX_DELEGATION_DAYS) throw badRequest(`Delegations last at most ${MAX_DELEGATION_DAYS} days`);
  const [d] = await db('iam.delegations').insert({ from_user_id: from, to_user_id: input.toUserId, role_code: input.roleCode, starts_at: s, ends_at: e, reason: input.reason, created_by: from }).returning('id');
  await audit(db, ctx, { action: 'delegate', objectType: 'delegation', objectId: d.id, reason: input.reason, after: input });
  const roleRow = await db('iam.roles').where({ code: input.roleCode }).first('name');
  await notify(db, { userIds: (await usersWithRoles(db, ['HAMU'])).filter((i) => i !== from), eventType: 'delegation_pending', vars: { actor: ctx.user.fullName, role: roleRow?.name ?? input.roleCode, delegate: to.full_name, from: input.startsAt.slice(0, 10), to: input.endsAt.slice(0, 10) }, link: '/admin/delegations' });
  return d.id as string;
}

export async function decideDelegation(db: Db, ctx: Ctx, id: string, decision: 'approve' | 'reject') {
  const d = await db('iam.delegations').where({ id }).forUpdate().first();
  if (!d) throw notFound('Delegation');
  if (d.status !== 'pending') throw invalidState('Already decided');
  if (d.created_by === ctx.user.id || d.to_user_id === ctx.user.id) throw sodViolation('You cannot approve a delegation you requested or receive');
  await db('iam.delegations').where({ id }).update({ status: decision === 'approve' ? 'approved' : 'rejected', approved_by: ctx.user.id, approved_at: db.fn.now() });
  await audit(db, ctx, { action: decision === 'approve' ? 'approve' : 'reject', objectType: 'delegation', objectId: id });
  await notify(db, { userIds: [d.created_by, d.to_user_id], eventType: 'delegation_decided', vars: { decision: decision === 'approve' ? 'approved' : 'rejected', delegate: '' } });
}

export async function revokeDelegation(db: Db, ctx: Ctx, id: string) {
  const d = await db('iam.delegations').where({ id }).first();
  if (!d) throw notFound('Delegation');
  if (d.from_user_id !== ctx.user.id && !ctx.user.roles.includes('HAMU')) throw forbidden();
  await db('iam.delegations').where({ id }).update({ status: 'revoked' });
  await audit(db, ctx, { action: 'revoke', objectType: 'delegation', objectId: id });
}

export async function listDelegations(db: Db, ctx: Ctx, all: boolean) {
  return db('iam.delegations as d').join('iam.users as f', 'f.id', 'd.from_user_id').join('iam.users as t', 't.id', 'd.to_user_id')
    .modify((q) => { if (!all) q.where((w) => w.where('d.from_user_id', ctx.user.id).orWhere('d.to_user_id', ctx.user.id)); })
    .select('d.*', 'f.full_name as from_name', 't.full_name as to_name').orderBy('d.created_at', 'desc').limit(200);
}

// ── sessions ──
export const listSessions = (db: Db, userId: string) =>
  db('iam.sessions').where({ user_id: userId }).whereNull('revoked_at').select('id', 'created_at', 'last_seen_at', 'expires_at', 'ip', 'user_agent', 'mfa_verified').orderBy('created_at', 'desc');

// ── quarterly access review ──
export async function generateAccessReview(db: Db, ctx: Ctx, quarter: string) {
  // each DACO confirms users in their departments; HAMU confirms county-wide role holders
  const dacos = await db('iam.user_roles as r').join('iam.users as u', 'u.id', 'r.user_id').where('r.role_code', 'DACO').whereNull('r.revoked_at').where('u.status', 'active').select('r.user_id', 'r.scope_ids');
  let made = 0;
  for (const d of dacos) {
    const users = await db('iam.user_roles as r').join('iam.users as u', 'u.id', 'r.user_id').whereNull('r.revoked_at').where('u.status', 'active')
      .whereRaw('r.scope_ids && ?::uuid[]', [d.scope_ids]).whereNot('r.user_id', d.user_id).distinct('r.user_id');
    for (const u of users) {
      const res = await db('iam.access_reviews').insert({ quarter, reviewer_id: d.user_id, user_id: u.user_id }).onConflict(['quarter', 'reviewer_id', 'user_id']).ignore().returning('id');
      made += res.length;
    }
  }
  const hamu = await usersWithRoles(db, ['HAMU']);
  const county = await db('iam.user_roles as r').join('iam.users as u', 'u.id', 'r.user_id').where('r.scope_type', 'county').whereNull('r.revoked_at').where('u.status', 'active').distinct('r.user_id');
  for (const h of hamu) for (const u of county) {
    if (u.user_id === h) continue;
    const res = await db('iam.access_reviews').insert({ quarter, reviewer_id: h, user_id: u.user_id }).onConflict(['quarter', 'reviewer_id', 'user_id']).ignore().returning('id');
    made += res.length;
  }
  await audit(db, ctx, { action: 'configure', objectType: 'access_review', reason: `generated ${quarter}`, after: { made } });
  await notify(db, { userIds: [...new Set([...dacos.map((d) => d.user_id), ...hamu])], eventType: 'access_review_due', vars: { quarter }, link: '/admin/access-review', dedupeKey: `access-review-${quarter}` });
  return made;
}

export const myAccessReviews = (db: Db, ctx: Ctx, quarter?: string) =>
  db('iam.access_reviews as a').join('iam.users as u', 'u.id', 'a.user_id').where('a.reviewer_id', ctx.user.id)
    .modify((q) => quarter && q.where('a.quarter', quarter))
    .select('a.id', 'a.quarter', 'a.decision', 'a.comment', 'a.decided_at', 'u.id as user_id', 'u.full_name', 'u.email')
    .select(db.raw(`(SELECT coalesce(json_agg(json_build_object('role', role_code, 'scopeType', scope_type)), '[]') FROM iam.user_roles r WHERE r.user_id = u.id AND r.revoked_at IS NULL) AS roles`))
    .orderBy('u.full_name');

export async function decideAccessReview(db: Db, ctx: Ctx, id: string, decision: 'keep' | 'revoke', comment?: string) {
  const r = await db('iam.access_reviews').where({ id, reviewer_id: ctx.user.id }).first();
  if (!r) throw notFound('Review item');
  await db('iam.access_reviews').where({ id }).update({ decision, comment: comment ?? null, decided_at: db.fn.now() });
  await audit(db, ctx, { action: 'configure', objectType: 'access_review', objectId: id, reason: decision, after: { userId: r.user_id, comment } });
  if (decision === 'revoke') {
    await notify(db, { userIds: await usersWithRoles(db, ['HAMU']), eventType: 'security_alert', vars: { what: 'Access review: revoke requested', detail: `${ctx.user.fullName} marked a user for revocation. Review in Users.` } });
  }
}

export const describe = describePermission;
