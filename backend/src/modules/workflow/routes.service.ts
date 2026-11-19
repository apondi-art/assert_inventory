import type { Db } from '../../platform/db.js';
import { badRequest, notFound } from '../../platform/errors.js';
import type { Ctx } from '../../platform/context.js';
import { ROLE_CODES } from '../../contracts/roles.js';
import type { StepDef } from '../../contracts/workflow-defaults.js';
import { audit } from '../audit/audit.service.js';

export interface RouteInput {
  documentType: string;
  name: string;
  conditions?: Record<string, unknown>;
  steps: (StepDef & { seq?: number; parallelGroup?: number | null; namedUserId?: string | null; canEdit?: boolean })[];
}

/** Create a route version. The previous version of the same name stops accepting new documents; in-flight documents keep theirs. */
export async function saveRoute(db: Db, ctx: Ctx | null, input: RouteInput) {
  const dt = await db('workflow.document_type').where({ code: input.documentType }).first();
  if (!dt) throw badRequest(`Unknown document type ${input.documentType}`);
  if (!input.steps.length) throw badRequest('A route needs at least one step');
  for (const s of input.steps) {
    for (const r of s.roles) if (!ROLE_CODES.includes(r as never)) throw badRequest(`Unknown role ${r}`);
    if (s.scope === 'named_user' && !s.namedUserId) throw badRequest('A named-user step needs a user');
  }
  const prev = await db('workflow.route').where({ document_type: input.documentType, name: input.name }).max({ v: 'version' }).first();
  const version = Number(prev?.v ?? 0) + 1;
  if (version > 1) await db('workflow.route').where({ document_type: input.documentType, name: input.name, is_active: true }).update({ is_active: false, active_to: db.fn.now() });
  const [route] = await db('workflow.route').insert({ document_type: input.documentType, version, name: input.name, conditions: JSON.stringify(input.conditions ?? {}), created_by: ctx?.user.id ?? null }).returning('*');
  let seq = 0;
  for (const s of input.steps) {
    seq = s.seq ?? seq + 1;
    await db('workflow.step').insert({
      route_id: route.id, seq, name: s.name, action_kind: s.kind ?? 'approve', approver_roles: s.roles, scope_rule: s.scope ?? 'county', named_user_id: s.namedUserId ?? null,
      parallel_group: s.parallelGroup ?? null, sla_hours: s.sla ?? 48, can_return: s.canReturn ?? true, can_edit: s.canEdit ?? false, esign_required: s.esign ?? true,
    });
  }
  if (ctx) await audit(db, ctx, { action: 'configure', objectType: 'workflow_route', objectId: route.id, after: { ...input, version } });
  return route;
}

export async function deactivateRoute(db: Db, ctx: Ctx, id: string) {
  const r = await db('workflow.route').where({ id }).first();
  if (!r) throw notFound('Route');
  const others = await db('workflow.route').where({ document_type: r.document_type, is_active: true }).whereNot({ id }).count({ n: '*' }).first();
  if (Number(others?.n ?? 0) === 0) throw badRequest('Keep at least one active route per document type');
  await db('workflow.route').where({ id }).update({ is_active: false, active_to: db.fn.now() });
  await audit(db, ctx, { action: 'configure', objectType: 'workflow_route', objectId: id, reason: 'deactivated' });
}

export async function listRoutes(db: Db, documentType?: string) {
  const routes: any[] = await db('workflow.route').modify((q) => documentType && q.where({ document_type: documentType })).orderBy(['document_type', 'name', 'version']);
  const steps: any[] = routes.length ? await db('workflow.step').whereIn('route_id', routes.map((r) => r.id)).orderBy(['seq', 'name']) : [];
  return routes.map((r) => ({ ...r, steps: steps.filter((s) => s.route_id === r.id) }));
}

export const listDocumentTypes = (db: Db) => db('workflow.document_type').orderBy(['sort_order', 'code']);
