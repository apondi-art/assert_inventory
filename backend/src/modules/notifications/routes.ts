import { z } from 'zod';
import { db } from '../../platform/db.js';
import { api } from '../../platform/http.js';
import { idParam, pageOf, pageQuery } from '../../platform/schemas.js';
import { notFound } from '../../platform/errors.js';
import { audit } from '../audit/audit.service.js';

const n = api('/notifications');
export const notificationsRouter = n.router;
const anyAuthed = { permission: undefined as undefined } as const;

n.get('/', {
  summary: 'My notifications', ...anyAuthed, query: pageQuery.extend({ unread: z.coerce.boolean().optional() }),
  handler: async ({ ctx, query }) => {
    const base = db('notifications.notification').where({ user_id: ctx.user.id }).modify((q) => query.unread && q.whereNull('read_at'));
    const [{ count }] = (await base.clone().count({ count: '*' })) as { count: string }[];
    const unread = await db('notifications.notification').where({ user_id: ctx.user.id }).whereNull('read_at').count({ n: '*' }).first();
    const rows = await base.clone().orderBy('created_at', 'desc').limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    return { ...pageOf(rows, Number(count), query.page, query.pageSize), unread: Number(unread?.n ?? 0) };
  },
});
n.get('/unread-count', {
  summary: 'Unread badge count', ...anyAuthed,
  handler: async ({ ctx }) => ({ unread: Number((await db('notifications.notification').where({ user_id: ctx.user.id }).whereNull('read_at').count({ n: '*' }).first())?.n ?? 0) }),
});
n.post('/:id/read', {
  summary: 'Mark one read', ...anyAuthed, params: idParam, status: 204,
  handler: async ({ ctx, params }) => { await db('notifications.notification').where({ id: params.id, user_id: ctx.user.id }).update({ read_at: db.fn.now() }); },
});
n.post('/read-all', {
  summary: 'Mark all read', ...anyAuthed, status: 204,
  handler: async ({ ctx }) => { await db('notifications.notification').where({ user_id: ctx.user.id }).whereNull('read_at').update({ read_at: db.fn.now() }); },
});
n.get('/preferences', {
  summary: 'My notification preferences', ...anyAuthed,
  handler: async ({ ctx }) => {
    const t = await db('notifications.template').orderBy('event_type');
    const p = await db('notifications.preference').where({ user_id: ctx.user.id });
    const pm = new Map(p.map((x) => [x.event_type as string, x]));
    return t.map((x) => ({ eventType: x.event_type, description: x.description, mandatory: x.mandatory, inApp: x.mandatory ? true : pm.get(x.event_type)?.in_app ?? true, email: x.mandatory ? true : pm.get(x.event_type)?.email ?? true }));
  },
});
n.put('/preferences/:eventType', {
  summary: 'Opt out of a non-mandatory notification', ...anyAuthed, params: z.object({ eventType: z.string() }), body: z.object({ inApp: z.boolean(), email: z.boolean() }), status: 204,
  handler: async ({ ctx, params, body }) => {
    const t = await db('notifications.template').where({ event_type: params.eventType }).first();
    if (!t) throw notFound('Notification type');
    if (t.mandatory) return;
    await db('notifications.preference').insert({ user_id: ctx.user.id, event_type: params.eventType, in_app: body.inApp, email: body.email }).onConflict(['user_id', 'event_type']).merge();
  },
});

n.get('/templates', { summary: 'Notification templates', permission: 'notifications.template.view', handler: () => db('notifications.template').orderBy('event_type') });
n.put('/templates/:eventType', {
  summary: 'Edit template wording', permission: 'notifications.template.configure', params: z.object({ eventType: z.string() }), status: 204,
  body: z.object({ titleTpl: z.string().min(3), bodyTpl: z.string().min(3), emailSubjectTpl: z.string().optional() }),
  handler: async ({ ctx, params, body }) => {
    const before = await db('notifications.template').where({ event_type: params.eventType }).first();
    if (!before) throw notFound('Template');
    await db.transaction(async (trx) => {
      await trx('notifications.template').where({ event_type: params.eventType }).update({ title_tpl: body.titleTpl, body_tpl: body.bodyTpl, email_subject_tpl: body.emailSubjectTpl ?? before.email_subject_tpl });
      await audit(trx, ctx, { action: 'configure', objectType: 'notification_template', objectId: params.eventType, before, after: body });
    });
  },
});
