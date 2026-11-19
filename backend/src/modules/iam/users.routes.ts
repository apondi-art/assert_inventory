import { z } from 'zod';
import { db } from '../../platform/db.js';
import { api, invalidateUser } from '../../platform/http.js';
import { dateStr, emailStr, idParam, pageOf, pageQuery } from '../../platform/schemas.js';
import { ROLE_CODES } from '../../contracts/roles.js';
import * as users from './users.service.js';
import * as rbac from './rbac.service.js';
import { revokeSession } from './sessions.js';
import { forbidden } from '../../platform/errors.js';

const roleAssignment = z.object({
  role: z.enum(ROLE_CODES as [string, ...string[]]),
  scopeType: z.enum(['county', 'department', 'store', 'own', 'none']).optional(),
  scopeIds: z.array(z.string().uuid()).optional(),
  validTo: dateStr.nullable().optional(),
});
type RA = z.infer<typeof roleAssignment>;
const ra = (r: RA[]) => r as unknown as users.RoleAssignment[];

const u = api('/users');
export const usersRouter = u.router;

u.get('/', {
  summary: 'List users (scoped)', permission: 'iam.user.view', query: pageQuery.extend({ q: z.string().optional(), status: z.string().optional(), role: z.string().optional() }),
  handler: async ({ ctx, query }) => {
    const r = await users.listUsers(db, ctx, query);
    return pageOf(r.rows, r.total, query.page, query.pageSize);
  },
});

u.post('/', {
  summary: 'Create a user and send an invitation (Head of AMU)', permission: 'iam.user.create', stepUp: true, idempotent: true,
  body: z.object({ email: emailStr, fullName: z.string().trim().min(2).max(200), phone: z.string().trim().optional(), personalNo: z.string().trim().optional(), jobTitle: z.string().trim().optional(), homeUnitId: z.string().uuid().nullable().optional(), roles: z.array(roleAssignment).min(1) }),
  handler: ({ ctx, body }) => db.transaction((trx) => users.createUser(trx, ctx, { ...body, roles: ra(body.roles) })),
});

u.get('/requests', {
  summary: 'List account requests', permission: ['iam.user.request', 'iam.user.create'], query: z.object({ status: z.string().optional() }),
  handler: ({ ctx, query }) => users.listAccountRequests(db, ctx, query.status),
});
u.post('/requests', {
  summary: 'Request an account for a colleague in your department', permission: 'iam.user.request', idempotent: true,
  body: z.object({ email: emailStr, fullName: z.string().trim().min(2), phone: z.string().optional(), personalNo: z.string().optional(), jobTitle: z.string().optional(), unitId: z.string().uuid().optional(), requestedRoles: z.array(roleAssignment).min(1), justification: z.string().trim().min(5) }),
  handler: async ({ ctx, body }) => ({ id: await db.transaction((trx) => users.requestAccount(trx, ctx, { ...body, requestedRoles: ra(body.requestedRoles) })) }),
});
u.post('/requests/:id/decision', {
  summary: 'Approve or reject an account request', permission: 'iam.user.create', stepUp: true, status: 200, params: idParam,
  body: z.object({ decision: z.enum(['approve', 'reject']), comment: z.string().optional(), roles: z.array(roleAssignment).optional() }),
  handler: ({ ctx, params, body }) => db.transaction((trx) => users.decideAccountRequest(trx, ctx, params.id, body.decision, body.comment, body.roles ? ra(body.roles) : undefined)),
});

u.get('/:id', { summary: 'Get a user', permission: 'iam.user.view', params: idParam, handler: ({ ctx, params }) => users.getUser(db, ctx, params.id) });

u.patch('/:id', {
  summary: 'Update profile fields', permission: 'iam.user.configure', params: idParam,
  body: z.object({ fullName: z.string().trim().min(2).optional(), phone: z.string().nullable().optional(), personalNo: z.string().nullable().optional(), jobTitle: z.string().nullable().optional(), homeUnitId: z.string().uuid().nullable().optional(), rowVersion: z.number().int() }),
  status: 204,
  handler: async ({ ctx, params, body }) => { await db.transaction((trx) => users.updateUser(trx, ctx, params.id, body)); invalidateUser(params.id); },
});

u.put('/:id/roles', {
  summary: 'Replace the roles and scopes of a user', permission: 'iam.role.assign', stepUp: true, params: idParam, status: 204,
  body: z.object({ roles: z.array(roleAssignment).min(1), reason: z.string().trim().min(3) }),
  handler: async ({ ctx, params, body }) => { await db.transaction((trx) => users.setUserRoles(trx, ctx, params.id, ra(body.roles), body.reason)); invalidateUser(params.id); },
});

u.post('/:id/deactivate', {
  summary: 'Deactivate (never delete); blocked while the user holds assets', permission: 'iam.user.configure', stepUp: true, params: idParam, status: 204,
  body: z.object({ reason: z.string().trim().min(3) }),
  handler: async ({ ctx, params, body }) => { await db.transaction((trx) => users.deactivateUser(trx, ctx, params.id, body.reason)); invalidateUser(params.id); },
});
u.post('/:id/reactivate', {
  summary: 'Reactivate a deactivated user', permission: 'iam.user.configure', stepUp: true, params: idParam, status: 204, body: z.object({ reason: z.string().trim().min(3) }),
  handler: async ({ ctx, params, body }) => { await db.transaction((trx) => users.reactivateUser(trx, ctx, params.id, body.reason)); invalidateUser(params.id); },
});
u.post('/:id/unlock', {
  summary: 'Clear a lockout', permission: ['iam.user.configure', 'iam.user.reset_mfa'], params: idParam, status: 204,
  handler: async ({ ctx, params }) => { await db.transaction((trx) => users.unlockUser(trx, ctx, params.id)); },
});
u.post('/:id/reset-mfa', {
  summary: 'Reset MFA (ICT or Head of AMU)', permission: 'iam.user.reset_mfa', stepUp: true, params: idParam, status: 204, body: z.object({ reason: z.string().trim().min(3) }),
  handler: async ({ ctx, params, body }) => { await db.transaction((trx) => users.resetUserMfa(trx, ctx, params.id, body.reason)); invalidateUser(params.id); },
});
u.post('/:id/resend-invite', {
  summary: 'Resend an invitation', permission: 'iam.user.create', params: idParam, status: 204,
  handler: async ({ ctx, params }) => { await db.transaction((trx) => users.resendInvite(trx, ctx, params.id)); },
});
u.post('/:id/statutory-grants', {
  summary: 'Assign a statutory approval to a named officer', permission: 'iam.role.assign', stepUp: true, params: idParam,
  body: z.object({ permissionKey: z.string(), legalBasis: z.string().trim().min(5), scopeType: z.enum(['county', 'department']).optional(), scopeIds: z.array(z.string().uuid()).optional() }),
  handler: async ({ ctx, params, body }) => { const id = await db.transaction((trx) => users.grantStatutory(trx, ctx, params.id, body)); invalidateUser(params.id); return { id }; },
});
u.delete('/statutory-grants/:id', {
  summary: 'Revoke a statutory grant', permission: 'iam.role.assign', stepUp: true, params: idParam, status: 204,
  handler: async ({ ctx, params }) => { await db.transaction((trx) => users.revokeStatutory(trx, ctx, params.id)); invalidateUser(); },
});
u.get('/:id/sessions', {
  summary: 'Active sessions of a user', permission: 'iam.session.view', params: idParam, handler: ({ params }) => rbac.listSessions(db, params.id),
});
u.delete('/sessions/:id', {
  summary: 'Revoke a session', permission: 'iam.session.revoke', params: idParam, status: 204,
  handler: async ({ ctx, params }) => {
    const s = await db('iam.sessions').where({ id: params.id }).first();
    if (!s) throw forbidden();
    await db.transaction(async (trx) => { await revokeSession(trx, params.id, `revoked by ${ctx.user.email}`); });
  },
});

// ── roles, matrix, delegations, access review ──
const r = api('/iam');
export const iamRouter = r.router;

r.get('/role-names', { summary: 'Display names of all roles (any signed-in user)', handler: () => rbac.roleNames(db) });
r.get('/role-holders', { summary: 'People currently holding each role', permission: ['workflow.route.view', 'iam.role.view'], handler: () => rbac.roleHolders(db) });
r.get('/roles', { summary: 'Roles with permission and user counts', permission: ['iam.role.view', 'iam.user.view'], handler: () => rbac.listRoles(db) });
r.get('/matrix', { summary: 'The role × permission matrix', permission: 'iam.matrix.view', handler: () => rbac.getMatrix(db) });
r.patch('/permissions/:key', {
  summary: 'Edit the plain-language wording of a permission (the code never changes)', permission: 'iam.matrix.configure', params: z.object({ key: z.string() }), status: 204,
  body: z.object({ label: z.string().trim().min(3).max(120).optional(), description: z.string().trim().min(3).max(400).optional(), group: z.string().trim().min(2).max(80).optional() }),
  handler: async ({ ctx, params, body }) => { await db.transaction((trx) => rbac.updatePermissionWording(trx, ctx, params.key, body)); },
});
r.patch('/roles/:code', {
  summary: 'Edit the name and description of a role (the code never changes)', permission: 'iam.matrix.configure', params: z.object({ code: z.string() }), status: 204,
  body: z.object({ name: z.string().trim().min(3).max(120).optional(), shortName: z.string().trim().min(2).max(60).optional(), description: z.string().trim().min(3).max(400).optional() }),
  handler: async ({ ctx, params, body }) => { await db.transaction((trx) => rbac.updateRoleWording(trx, ctx, params.code, body)); },
});
r.get('/matrix/changes', { summary: 'Matrix change requests', permission: 'iam.matrix.view', query: z.object({ status: z.string().optional() }), handler: ({ query }) => rbac.listMatrixChanges(db, query.status) });
r.post('/matrix/changes', {
  summary: 'Propose a matrix change (needs a second reviewer)', permission: 'iam.matrix.configure', stepUp: true,
  body: z.object({ changes: z.array(z.object({ role: z.string(), permissionKey: z.string(), grant: z.boolean() })).min(1), reason: z.string().trim().min(5) }),
  handler: async ({ ctx, body }) => ({ id: await db.transaction((trx) => rbac.proposeMatrixChange(trx, ctx, body.changes, body.reason)) }),
});
r.post('/matrix/changes/:id/decision', {
  summary: 'Approve or reject a matrix change (not your own)', permission: 'iam.matrix.approve', stepUp: true, params: idParam, status: 204,
  body: z.object({ decision: z.enum(['approve', 'reject']), comment: z.string().optional() }),
  handler: async ({ ctx, params, body }) => { await db.transaction((trx) => rbac.decideMatrixChange(trx, ctx, params.id, body.decision, body.comment)); invalidateUser(); },
});
r.post('/matrix/changes/:id/withdraw', {
  summary: 'Withdraw your pending change', permission: 'iam.matrix.configure', params: idParam, status: 204,
  handler: async ({ ctx, params }) => { await db.transaction((trx) => rbac.withdrawMatrixChange(trx, ctx, params.id)); },
});

r.get('/delegations', { summary: 'Delegations', permission: 'iam.delegation.view', query: z.object({ all: z.coerce.boolean().optional() }), handler: ({ ctx, query }) => rbac.listDelegations(db, ctx, !!query.all && ctx.user.roles.includes('HAMU')) });
r.get('/delegations/mine', { summary: 'My delegations', permission: 'iam.delegation.create', handler: ({ ctx }) => rbac.listDelegations(db, ctx, false) });
r.post('/delegations', {
  summary: 'Delegate a role you hold for a fixed period', permission: 'iam.delegation.create', stepUp: true,
  body: z.object({ toUserId: z.string().uuid(), roleCode: z.string(), startsAt: z.string(), endsAt: z.string(), reason: z.string().trim().min(3) }),
  handler: async ({ ctx, body }) => ({ id: await db.transaction((trx) => rbac.createDelegation(trx, ctx, body)) }),
});
r.post('/delegations/:id/decision', {
  summary: 'Approve or reject a delegation', permission: 'iam.delegation.approve', stepUp: true, params: idParam, status: 204,
  body: z.object({ decision: z.enum(['approve', 'reject']) }),
  handler: async ({ ctx, params, body }) => { await db.transaction((trx) => rbac.decideDelegation(trx, ctx, params.id, body.decision)); invalidateUser(); },
});
r.post('/delegations/:id/revoke', {
  summary: 'Revoke a delegation', permission: ['iam.delegation.create', 'iam.delegation.approve'], params: idParam, status: 204,
  handler: async ({ ctx, params }) => { await db.transaction((trx) => rbac.revokeDelegation(trx, ctx, params.id)); invalidateUser(); },
});

r.post('/access-reviews/generate', {
  summary: 'Open a quarterly access review', permission: 'iam.user.configure', status: 200, body: z.object({ quarter: z.string().regex(/^\d{4}-Q[1-4]$/) }),
  handler: async ({ ctx, body }) => ({ created: await db.transaction((trx) => rbac.generateAccessReview(trx, ctx, body.quarter)) }),
});
r.get('/access-reviews/mine', { summary: 'Users I must confirm', permission: 'iam.access_review.view', query: z.object({ quarter: z.string().optional() }), handler: ({ ctx, query }) => rbac.myAccessReviews(db, ctx, query.quarter) });
r.post('/access-reviews/:id/decision', {
  summary: 'Keep or revoke a user\'s access', permission: 'iam.access_review.confirm', params: idParam, status: 204,
  body: z.object({ decision: z.enum(['keep', 'revoke']), comment: z.string().optional() }),
  handler: async ({ ctx, params, body }) => { await db.transaction((trx) => rbac.decideAccessReview(trx, ctx, params.id, body.decision, body.comment)); },
});
