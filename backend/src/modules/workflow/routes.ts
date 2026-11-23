import { z } from 'zod';
import { db } from '../../platform/db.js';
import { api } from '../../platform/http.js';
import { idParam, pageQuery, pageOf } from '../../platform/schemas.js';
import { forbidden } from '../../platform/errors.js';
import { ROLE_CODES } from '../../contracts/roles.js';
import { can } from '../iam/permissions.js';
import * as engine from './engine.js';
import * as routes from './routes.service.js';

const w = api('/workflow');
export const workflowRouter = w.router;
const doc = z.object({ type: z.string().min(2).max(5), id: z.string().uuid() });

w.get('/inbox', {
  summary: 'My approval inbox (by age)', permission: 'workflow.queue.view',
  query: pageQuery.extend({ type: z.string().optional(), departmentId: z.string().uuid().optional(), minAmount: z.string().optional(), maxAmount: z.string().optional() }),
  handler: async ({ ctx, query }) => { const r = await engine.inbox(db, ctx, query); return pageOf(r.rows, r.total, query.page, query.pageSize); },
});
w.get('/submissions', {
  summary: 'Documents I submitted', permission: 'workflow.queue.view', query: pageQuery.extend({ state: z.string().optional() }),
  handler: async ({ ctx, query }) => { const r = await engine.submissions(db, ctx, query); return pageOf(r.rows, r.total, query.page, query.pageSize); },
});
w.get('/instances/:id', {
  summary: 'An approval with its steps and timeline', permission: 'workflow.queue.view', params: idParam,
  handler: async ({ ctx, params }) => {
    const i = await engine.getInstance(db, params.id, { withDocument: true });
    const involved = i.initiatorId === ctx.user.id || i.timeline.some((t) => t.userId === ctx.user.id) || i.steps.some((s) => s.eligible.some((e) => e.id === ctx.user.id));
    if (!involved && !can(ctx.user, 'workflow.route.view') && !can(ctx.user, 'audit.event.view_all')) throw forbidden();
    return i;
  },
});
w.post('/instances/:id/act', {
  summary: 'Approve, return, reject or request information', permission: 'workflow.queue.view', params: idParam, status: 200, idempotent: true,
  body: z.object({ action: z.enum(['approve', 'reject', 'return', 'request_info', 'provide_info']), comment: z.string().max(2000).optional(), stepId: z.string().uuid().optional() }),
  handler: ({ ctx, params, body }) => db.transaction((trx) => engine.act(trx, ctx, params.id, body)),
});
w.get('/documents/:type/:id', {
  summary: 'All approval cycles of a document (history tab)', permission: 'workflow.queue.view', params: doc,
  handler: ({ params }) => engine.allInstancesForDocument(db, params.type, params.id),
});
w.post('/documents/:type/:id/submit', {
  summary: 'Submit a registered document type for approval', permission: 'workflow.queue.view', params: doc, status: 200, idempotent: true,
  handler: ({ ctx, params }) => db.transaction((trx) => engine.submit(trx, ctx, params.type, params.id)),
});
w.post('/documents/:type/:id/withdraw', {
  summary: 'Recall (to draft) or cancel before the first approval', permission: 'workflow.queue.view', params: doc, status: 200,
  body: z.object({ kind: z.enum(['recall', 'cancel']), comment: z.string().optional() }),
  handler: ({ ctx, params, body }) => db.transaction((trx) => engine.withdraw(trx, ctx, params.type, params.id, body.kind, body.comment)),
});
w.get('/exceptions', { summary: 'Documents with no eligible approver', permission: 'workflow.exception.view', handler: () => engine.exceptions(db) });
w.post('/exceptions/:id/resolve', {
  summary: 'Nominate an approver for an exception', permission: 'workflow.exception.resolve', stepUp: true, params: idParam, status: 204,
  body: z.object({ userId: z.string().uuid(), note: z.string().trim().min(3) }),
  handler: async ({ ctx, params, body }) => { await db.transaction((trx) => engine.resolveException(trx, ctx, params.id, body.userId, body.note)); },
});
w.get('/turnaround', { summary: 'Approvals turnaround and SLA breaches', permission: ['workflow.route.view', 'audit.event.view_all'], handler: () => engine.turnaround(db) });

w.get('/document-types', { summary: 'Document types', permission: 'workflow.queue.view', handler: () => routes.listDocumentTypes(db) });
w.get('/routes', { summary: 'Approval routes with steps', permission: 'workflow.route.view', query: z.object({ documentType: z.string().optional() }), handler: ({ query }) => routes.listRoutes(db, query.documentType) });
w.post('/routes', {
  summary: 'Save a route (creates a new version)', permission: 'workflow.route.configure', stepUp: true,
  body: z.object({
    documentType: z.string(), name: z.string().trim().min(2), conditions: z.record(z.string(), z.unknown()).optional(),
    steps: z.array(z.object({
      name: z.string().min(2), roles: z.array(z.enum(ROLE_CODES as [string, ...string[]])), scope: z.enum(['initiator_department', 'receiving_department', 'county', 'named_user', 'role_only']).optional(),
      kind: z.enum(['approve', 'endorse', 'accept', 'validate', 'statutory_approve']).optional(), sla: z.number().int().min(1).max(720).optional(), canReturn: z.boolean().optional(), esign: z.boolean().optional(),
      seq: z.number().int().min(1).optional(), parallelGroup: z.number().int().nullable().optional(), namedUserId: z.string().uuid().nullable().optional(), canEdit: z.boolean().optional(),
    })).min(1),
  }),
  handler: async ({ ctx, body }) => ({ id: (await db.transaction((trx) => routes.saveRoute(trx, ctx, body))).id }),
});
w.post('/routes/:id/deactivate', {
  summary: 'Deactivate a route version', permission: 'workflow.route.configure', stepUp: true, params: idParam, status: 204,
  handler: async ({ ctx, params }) => { await db.transaction((trx) => routes.deactivateRoute(trx, ctx, params.id)); },
});
