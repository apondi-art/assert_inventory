import { z } from 'zod';
import { db } from '../../platform/db.js';
import { api } from '../../platform/http.js';
import { dateStr, pageOf, pageQuery } from '../../platform/schemas.js';
import { scopeFor } from '../iam/permissions.js';
import { verifyChain } from './audit.service.js';
import type { Ctx } from '../../platform/context.js';

const a = api('/audit');
export const auditRouter = a.router;

/** Audit rows the caller may see: all (HAMU/AMUO/IA/DF/CECM/GOV), own department's, or own actions only. */
function scoped(ctx: Ctx) {
  const all = scopeFor(ctx.user, 'audit.event.view_all');
  const some = scopeFor(ctx.user, 'audit.event.view');
  return (q: import('knex').Knex.QueryBuilder) => {
    if (all.countyWide) return q;
    q.where((w) => {
      w.where('e.user_id', ctx.user.id);
      if (some.departmentIds.length) w.orWhereIn('e.department_id', some.departmentIds);
    });
    return q;
  };
}

const cols = ['e.id', 'e.seq', 'e.occurred_at', 'e.user_id', 'e.acting_for_user_id', 'e.role_used', 'e.ip', 'e.action', 'e.object_type', 'e.object_id', 'e.document_no', 'e.department_id', 'e.before', 'e.after', 'e.reason', 'e.request_id'];

a.get('/', {
  summary: 'Search the audit trail', permission: 'audit.event.view',
  query: pageQuery.extend({ userId: z.string().uuid().optional(), objectType: z.string().optional(), objectId: z.string().optional(), action: z.string().optional(), departmentId: z.string().uuid().optional(), from: dateStr.optional(), to: dateStr.optional(), q: z.string().optional() }),
  handler: async ({ ctx, query }) => {
    const base = scoped(ctx)(db('audit.audit_event as e'));
    if (query.userId) base.where('e.user_id', query.userId);
    if (query.objectType) base.where('e.object_type', query.objectType);
    if (query.objectId) base.where('e.object_id', query.objectId);
    if (query.action) base.where('e.action', query.action);
    if (query.departmentId) base.where('e.department_id', query.departmentId);
    if (query.from) base.where('e.occurred_at', '>=', query.from);
    if (query.to) base.where('e.occurred_at', '<', db.raw(`(?::date + 1)`, [query.to]));
    if (query.q) base.where((w) => w.whereILike('e.document_no', `%${query.q}%`).orWhereILike('e.reason', `%${query.q}%`).orWhereILike('e.object_type', `%${query.q}%`));
    const [{ count }] = (await base.clone().count({ count: '*' })) as { count: string }[];
    const rows = await base.clone().leftJoin('iam.users as u', 'u.id', 'e.user_id').select(...cols, 'u.full_name as user_name').orderBy('e.occurred_at', 'desc').limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    return pageOf(rows, Number(count), query.page, query.pageSize);
  },
});

a.get('/object/:type/:id', {
  summary: 'History tab: audit events for one record', permission: 'audit.event.view', params: z.object({ type: z.string(), id: z.string() }),
  handler: async ({ ctx, params }) =>
    scoped(ctx)(db('audit.audit_event as e')).where({ 'e.object_type': params.type, 'e.object_id': params.id }).leftJoin('iam.users as u', 'u.id', 'e.user_id')
      .select(...cols, 'u.full_name as user_name').orderBy('e.occurred_at', 'desc').limit(500),
});

a.get('/verify', {
  summary: 'Recompute the audit hash chains', permission: 'audit.event.view_all', status: 200, handler: () => verifyChain(db),
});

a.get('/failed-logins', {
  summary: 'Failed sign-ins (security report)', permission: ['audit.event.view_all', 'audit.technical.view'], query: pageQuery,
  handler: async ({ query }) => {
    const base = db('audit.audit_event as e').where('e.action', 'failed_login');
    const [{ count }] = (await base.clone().count({ count: '*' })) as { count: string }[];
    const rows = await base.clone().select('e.occurred_at', 'e.ip', 'e.reason', 'e.after', 'e.object_id').orderBy('e.occurred_at', 'desc').limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    return pageOf(rows, Number(count), query.page, query.pageSize);
  },
});
