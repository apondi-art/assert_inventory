import type { Db } from '../../platform/db.js';
import { AppError, ErrorCode, badRequest, forbidden, invalidState, notFound, sodViolation } from '../../platform/errors.js';
import type { Ctx } from '../../platform/context.js';
import { sha256, stableStringify } from '../../platform/crypto.js';
import { D, eatStamp } from '../../utils/conventions.js';
import { audit, recordAudit } from '../audit/audit.service.js';
import { notify, usersWithRoles } from '../notifications/notifications.service.js';
import { addWorkingHours, loadHolidays, workingHoursBetween } from '../core/calendar.js';
import { roleHas } from '../iam/permissions.js';
import { DocumentSnapshot, WorkflowState, getHandler } from './registry.js';
import { attachmentOwnerOf } from '../files/files.service.js';

export interface StepRow {
  id: string; route_id: string; seq: number; name: string; action_kind: string; approver_roles: string[]; scope_rule: string;
  named_user_id: string | null; parallel_group: number | null; sla_hours: number; can_return: boolean; can_edit: boolean; esign_required: boolean;
}

const ACTION_PERMISSION: Record<string, string> = {
  approve: 'approve', endorse: 'endorse', accept: 'approve', validate: 'validate_post', statutory_approve: 'statutory_approve',
};

// ── route selection ─────────────────────────────────────────────────────────
type Conditions = {
  asset_class?: string[]; department?: string[]; store?: string[]; no_department?: boolean; amount_gte?: string; amount_lt?: string;
  /** Report downloads: which report, unmasked personal data, how many rows, the requester's role. */
  dataset?: string[]; personal_data?: boolean; rows_gte?: number; requester_role?: string[]; [k: string]: unknown;
};

function matchConditions(c: Conditions, s: DocumentSnapshot): number | null {
  let specificity = 0;
  const attr = (k: string) => s.attrs?.[k];
  if (c.asset_class?.length) { if (!c.asset_class.includes(String(attr('assetClass')))) return null; specificity++; }
  if (c.department?.length) { if (!s.departmentId || !c.department.includes(s.departmentId)) return null; specificity++; }
  if (c.no_department) { if (s.departmentId) return null; specificity++; }
  if (c.store?.length) { if (!c.store.includes(String(attr('storeId')))) return null; specificity++; }
  if (c.amount_gte !== undefined) { if (s.amount == null || D(s.amount).lt(c.amount_gte)) return null; specificity++; }
  if (c.amount_lt !== undefined) { if (s.amount == null || D(s.amount).gte(c.amount_lt)) return null; specificity++; }
  // Each extra condition still counts as one; the small fractions settle ties between single conditions,
  // so personal data outranks the report, then the requester's role, then the size.
  if (c.personal_data) { if (attr('personalData') !== true) return null; specificity += 1.3; }
  if (c.dataset?.length) { if (!c.dataset.includes(String(attr('dataset')))) return null; specificity += 1.2; }
  if (c.requester_role?.length) { const held = (attr('requesterRoles') as string[] | undefined) ?? []; if (!held.some((r) => c.requester_role!.includes(r))) return null; specificity += 1.1; }
  if (c.rows_gte !== undefined) { if (attr('rows') === undefined || Number(attr('rows')) < Number(c.rows_gte)) return null; specificity += 1.05; }
  return specificity;
}

export async function selectRoute(db: Db, type: string, s: DocumentSnapshot) {
  const routes = await db('workflow.route').where({ document_type: type, is_active: true })
    .where('active_from', '<=', db.fn.now()).andWhere((q) => q.whereNull('active_to').orWhere('active_to', '>', db.fn.now()));
  let best: { route: (typeof routes)[number]; spec: number } | null = null;
  for (const r of routes) {
    const spec = matchConditions(r.conditions as Conditions, s);
    if (spec === null) continue;
    // most specific wins; then the newest version; then the id, so two routes that tie are always resolved the same way
    if (!best || spec > best.spec || (spec === best.spec && (r.version > best.route.version || (r.version === best.route.version && String(r.id) > String(best.route.id))))) best = { route: r, spec };
  }
  if (!best) throw new AppError(409, `No approval route is configured for ${type}. Ask the Head of AMU to set one up.`, ErrorCode.INVALID_STATE);
  return best.route;
}

// ── approver resolution ─────────────────────────────────────────────────────
/** Who already acted in THIS approval cycle (a resubmission after a return starts a fresh cycle). */
async function priorActorIds(db: Db, instanceId: string): Promise<string[]> {
  const rows = await db('workflow.action').where({ instance_id: instanceId }).whereIn('action', ['approve', 'reject', 'return', 'request_info']).distinct('user_id');
  return rows.map((r) => r.user_id);
}

interface Candidate { userId: string; role: string; scopeType: string; scopeIds: string[] }

async function candidates(db: Db, roles: string[]): Promise<Candidate[]> {
  const direct = await db('iam.user_roles as r').join('iam.users as u', 'u.id', 'r.user_id')
    .whereIn('r.role_code', roles).whereNull('r.revoked_at').andWhere('u.status', 'active')
    .andWhere('r.valid_from', '<=', db.raw('current_date')).andWhere((q) => q.whereNull('r.valid_to').orWhere('r.valid_to', '>=', db.raw('current_date')))
    .select('r.user_id', 'r.role_code', 'r.scope_type', 'r.scope_ids');
  const out: Candidate[] = direct.map((r) => ({ userId: r.user_id, role: r.role_code, scopeType: r.scope_type, scopeIds: r.scope_ids ?? [] }));
  const dels = await db('iam.delegations as d').join('iam.users as t', 't.id', 'd.to_user_id').join('iam.users as f', 'f.id', 'd.from_user_id')
    .whereIn('d.role_code', roles).where('d.status', 'approved').andWhere('d.starts_at', '<=', db.fn.now()).andWhere('d.ends_at', '>', db.fn.now())
    .andWhere('t.status', 'active').andWhere('f.status', 'active').select('d.from_user_id', 'd.to_user_id', 'd.role_code');
  for (const d of dels) {
    const src = await db('iam.user_roles').where({ user_id: d.from_user_id, role_code: d.role_code }).whereNull('revoked_at');
    for (const r of src) out.push({ userId: d.to_user_id, role: d.role_code, scopeType: r.scope_type, scopeIds: r.scope_ids ?? [] });
  }
  return out;
}

export async function resolveApprovers(
  db: Db, step: StepRow, inst: { id: string; department_id: string | null; receiving_department_id: string | null; initiator_id: string; document_type: string; document_id: string },
  involved: string[] = [],
): Promise<string[]> {
  const excluded = new Set<string>([inst.initiator_id, ...involved, ...(await priorActorIds(db, inst.id))]);
  if (step.scope_rule === 'named_user' && step.named_user_id) {
    const u = await db('iam.users').where({ id: step.named_user_id, status: 'active' }).first('id');
    return u && !excluded.has(u.id) ? [u.id] : [];
  }
  const doc = await db('workflow.document_type').where({ code: inst.document_type }).first();
  const permKey = doc ? `${doc.permission_prefix}.${ACTION_PERMISSION[step.action_kind] ?? 'approve'}` : null;
  const permExists = permKey ? !!(await db('iam.permissions').where({ key: permKey }).first('key')) : false;
  const extra = permExists ? await db('iam.user_permission_grants').where({ permission_key: permKey! }).whereNull('revoked_at').select('user_id', 'scope_type', 'scope_ids') : [];
  const target = step.scope_rule === 'receiving_department' ? inst.receiving_department_id : inst.department_id;
  const ok = new Set<string>();
  // `direct` = a one-off grant (iam.user_permission_grants). `role_only` waives the scope of a ROLE HOLDER (a store-scoped
  // storekeeper still qualifies) but never of a direct grant: those keep the usual department / county check.
  const covers = (type: string, ids: string[], direct = false) => {
    if (step.scope_rule === 'role_only' && !direct) return true;
    if (step.scope_rule === 'county') return type === 'county';
    if (type === 'county') return true;
    if (type === 'department') return !!target && ids.includes(target);
    return false;
  };
  for (const c of await candidates(db, step.approver_roles)) {
    if (excluded.has(c.userId)) continue;
    if (permExists && !roleHas(c.role, permKey!)) continue;
    if (covers(c.scopeType, c.scopeIds)) ok.add(c.userId);
  }
  for (const e of extra) if (!excluded.has(e.user_id) && (step.approver_roles.length === 0 || step.action_kind === 'statutory_approve') && covers(e.scope_type, e.scope_ids ?? [], true)) ok.add(e.user_id);
  return [...ok];
}

// ── opening steps ───────────────────────────────────────────────────────────
async function stepsAtSeq(db: Db, routeId: string, seq: number): Promise<StepRow[]> {
  return db('workflow.step').where({ route_id: routeId, seq }).orderBy('name');
}

async function openSteps(db: Db, inst: Record<string, any>, seq: number, involved: string[]): Promise<boolean> {
  const steps = await stepsAtSeq(db, inst.route_id, seq);
  const holidays = await loadHolidays(db, new Date(), new Date(Date.now() + 120 * 86400_000));
  let anyExceptional = false;
  for (const st of steps) {
    const eligible = await resolveApprovers(db, st, inst as never, involved);
    const due = addWorkingHours(new Date(), st.sla_hours, holidays);
    await db('workflow.pending_step').where({ instance_id: inst.id, step_id: st.id }).del();
    await db('workflow.pending_step').insert({ instance_id: inst.id, step_id: st.id, seq: st.seq, eligible_user_ids: eligible, due_at: due });
    if (!eligible.length) {
      anyExceptional = true;
      await notify(db, { userIds: await usersWithRoles(db, ['HAMU']), eventType: 'workflow_exception', vars: { docType: await typeName(db, inst.document_type), docNo: inst.document_no, step: st.name }, link: '/workflow/exceptions', dedupeKey: `exc-${inst.id}-${st.id}` });
    } else {
      await notify(db, { userIds: eligible, eventType: 'approval_waiting', vars: { docType: await typeName(db, inst.document_type), docNo: inst.document_no, title: inst.title, initiator: await nameOf(db, inst.initiator_id), step: st.name, due: eatStamp(due) }, link: `/approvals/${inst.id}`, dedupeKey: `wait-${inst.id}-${st.id}` });
    }
  }
  await db('workflow.instance').where({ id: inst.id }).update({ current_seq: seq, state: anyExceptional ? 'exception' : 'in_approval', updated_at: db.fn.now() });
  return !anyExceptional;
}

/** Transaction type shown in plain words in messages ("Asset transfer", not TRF). */
const typeNames = new Map<string, string>();
async function typeName(db: Db, code: string): Promise<string> {
  if (!typeNames.has(code)) typeNames.set(code, (await db('workflow.document_type').where({ code }).first('name'))?.name ?? code);
  return typeNames.get(code)!;
}

const nameOf = async (db: Db, id: string) => (await db('iam.users').where({ id }).first('full_name'))?.full_name ?? 'Someone';
const actorOf = (ctx: Ctx) => ({ userId: ctx.user.id, actingForUserId: ctx.user.grants.find((g) => g.actingFor)?.actingFor ?? null, roleUsed: ctx.user.roles[0], sessionId: ctx.sessionId, ip: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId });

async function mirror(db: Db, inst: { document_type: string; document_id: string; id: string }, state: WorkflowState, comment?: string, actorId?: string) {
  const h = getHandler(inst.document_type);
  if (h?.onState) await h.onState(db as never, inst.document_id, state, { instanceId: inst.id, comment, actorId });
}

// ── submit ──────────────────────────────────────────────────────────────────
export async function submit(db: Db, ctx: Ctx, type: string, documentId: string, override?: Partial<DocumentSnapshot>) {
  const dt = await db('workflow.document_type').where({ code: type }).first();
  if (!dt) throw badRequest(`Unknown asset transaction type ${type}`);
  const h = getHandler(type);
  const base = h ? await h.load(db as never, documentId) : undefined;
  if (!base && !override) throw badRequest(`No handler registered for ${type}`);
  const snap: DocumentSnapshot = { documentNo: documentId, title: type, initiatorId: ctx.user.id, departmentId: null, ...base, ...override } as DocumentSnapshot;
  if (snap.initiatorId !== ctx.user.id) throw forbidden('Only the person who created this request can submit it');
  const live = await db('workflow.instance').where({ document_type: type, document_id: documentId }).whereIn('state', ['in_approval', 'approved', 'exception']).first('id');
  if (live) throw invalidState('This request is already in approval');
  const done = await db('workflow.instance').where({ document_type: type, document_id: documentId }).whereIn('state', ['posted', 'reversed']).first('id');
  if (done) throw invalidState('This asset transaction has already been posted');

  const route = await selectRoute(db, type, snap);
  const first = await db('workflow.step').where({ route_id: route.id }).min({ m: 'seq' }).first();
  if (first?.m == null) throw new AppError(409, `The approval route "${route.name}" has no steps`, ErrorCode.INVALID_STATE);
  const [inst] = await db('workflow.instance').insert({
    document_type: type, document_id: documentId, document_no: snap.documentNo, route_id: route.id, route_version: route.version, state: 'in_approval',
    current_seq: first.m, initiator_id: ctx.user.id, department_id: snap.departmentId, receiving_department_id: snap.receivingDepartmentId ?? null,
    amount: snap.amount ?? null, title: snap.title, snapshot: JSON.stringify({ hash: sha256(stableStringify(snap.data ?? snap)), involved: snap.involvedUserIds ?? [], data: snap.data ?? null }),
  }).returning('*');
  await db('workflow.action').insert({ instance_id: inst.id, user_id: ctx.user.id, action: 'submit', ip: ctx.ip, device: ctx.userAgent.slice(0, 200) });
  await recordAudit(db, actorOf(ctx), { action: 'submit', objectType: type, objectId: documentId, documentNo: snap.documentNo, departmentId: snap.departmentId, after: { instanceId: inst.id, route: route.name, version: route.version } });
  await openSteps(db, inst, first.m, snap.involvedUserIds ?? []);
  await mirror(db, inst, 'in_approval', undefined, ctx.user.id);
  return getInstance(db, inst.id);
}

// ── acting ──────────────────────────────────────────────────────────────────
export type ActionKind = 'approve' | 'reject' | 'return' | 'request_info' | 'provide_info';

async function lockInstance(db: Db, id: string) {
  const inst = await db('workflow.instance').where({ id }).forUpdate().first();
  if (!inst) throw notFound('Approval');
  return inst;
}

export async function act(db: Db, ctx: Ctx, instanceId: string, input: { action: ActionKind; comment?: string; stepId?: string }) {
  const inst = await lockInstance(db, instanceId);
  if (input.action === 'provide_info') {
    if (inst.initiator_id !== ctx.user.id) throw forbidden('Only the initiator can provide information');
    if (!inst.sla_paused_at) throw invalidState('Nothing is waiting for information');
    const paused = Math.round((Date.now() - new Date(inst.sla_paused_at).getTime()) / 1000);
    await db('workflow.pending_step').where({ instance_id: instanceId }).whereNull('completed_at').update({ paused_seconds: db.raw('paused_seconds + ?', [paused]), due_at: db.raw(`due_at + make_interval(secs => ?)`, [paused]) });
    await db('workflow.instance').where({ id: instanceId }).update({ sla_paused_at: null });
    await db('workflow.action').insert({ instance_id: instanceId, user_id: ctx.user.id, action: 'provide_info', comment: input.comment ?? null, ip: ctx.ip });
    return getInstance(db, instanceId);
  }
  if (inst.state !== 'in_approval') throw invalidState(inst.state === 'exception' ? 'This request is in the exception queue; the Head of AMU must assign an approver' : `This document is ${inst.state}`);

  const pend: any[] = await db('workflow.pending_step as p').join('workflow.step as s', 's.id', 'p.step_id')
    .where('p.instance_id', instanceId).whereNull('p.completed_at').modify((q) => input.stepId && q.where('p.step_id', input.stepId)).select('p.*', 's.name as step_name', 's.can_return', 's.esign_required', 's.action_kind');
  const mine = pend.find((p) => (p.eligible_user_ids as string[]).includes(ctx.user.id));
  const snapMeta = (inst.snapshot ?? {}) as { hash?: string; involved?: string[] };

  // Segregation of duties (guide §4): initiator, anyone who already acted, custodian / borrower.
  if (ctx.user.id === inst.initiator_id) throw sodViolation('You cannot approve a transaction you initiated');
  if ((snapMeta.involved ?? []).includes(ctx.user.id)) throw sodViolation('You cannot approve a transaction where you are the custodian, borrower or holder');
  // A failed posting reopens the last step; that approver may retry (they are not approving a new step).
  const retry = !!inst.post_error && !!(await db('workflow.action').where({ instance_id: instanceId, user_id: ctx.user.id, action: 'approve', step_id: mine?.step_id ?? null }).first('id'));
  if (!retry && (await priorActorIds(db, inst.id)).includes(ctx.user.id)) throw sodViolation('You already acted on this request; another officer must take the next step');
  if (!mine) throw forbidden('You are not an eligible approver for the open step of this request');

  const actingFor = ctx.user.grants.find((g) => g.actingFor)?.actingFor ?? null;
  const base = { instance_id: instanceId, step_id: mine.step_id, seq: mine.seq, user_id: ctx.user.id, acting_for_user_id: actingFor, ip: ctx.ip, device: ctx.userAgent.slice(0, 200) };
  const needComment = input.action === 'reject' || input.action === 'return';
  if (needComment && !input.comment?.trim()) throw badRequest('A reason is required');

  if (input.action === 'request_info') {
    await db('workflow.instance').where({ id: instanceId }).update({ sla_paused_at: db.fn.now() });
    await db('workflow.action').insert({ ...base, action: 'request_info', comment: input.comment ?? null });
    await notify(db, { userIds: [inst.initiator_id], eventType: 'approval_returned', vars: { actor: ctx.user.fullName, docType: await typeName(db, inst.document_type), docNo: inst.document_no, comment: `More information requested: ${input.comment ?? ''}` }, link: `/approvals/${instanceId}` });
    return getInstance(db, instanceId);
  }

  if (input.action === 'return') {
    if (!mine.can_return) throw badRequest('This step cannot return the request');
    await db('workflow.action').insert({ ...base, action: 'return', comment: input.comment });
    await closeInstance(db, inst, 'returned', input.comment!, ctx);
    await notify(db, { userIds: [inst.initiator_id], eventType: 'approval_returned', vars: { actor: ctx.user.fullName, docType: await typeName(db, inst.document_type), docNo: inst.document_no, comment: input.comment }, link: `/approvals/${instanceId}` });
    return getInstance(db, instanceId);
  }
  if (input.action === 'reject') {
    await db('workflow.action').insert({ ...base, action: 'reject', comment: input.comment });
    await closeInstance(db, inst, 'rejected', input.comment!, ctx);
    await notify(db, { userIds: [inst.initiator_id], eventType: 'approval_rejected', vars: { actor: ctx.user.fullName, docType: await typeName(db, inst.document_type), docNo: inst.document_no, comment: input.comment }, link: `/approvals/${instanceId}` });
    return getInstance(db, instanceId);
  }

  // approve: e-signature = SHA-256(document snapshot hash + user + time + ip), re-auth enforced by the route (stepUp)
  if (mine.esign_required && !ctx.stepUpValid) throw new AppError(401, 'Confirm your identity to sign this approval', ErrorCode.STEP_UP_REQUIRED);
  const at = new Date();
  const signature = sha256(stableStringify({ doc: snapMeta.hash, user: ctx.user.id, at: at.toISOString(), ip: ctx.ip, step: mine.step_id }));
  await db('workflow.action').insert({ ...base, action: 'approve', comment: input.comment ?? null, signature_hash: signature });
  await db('workflow.pending_step').where({ id: mine.id }).update({ completed_at: db.fn.now() });
  await recordAudit(db, actorOf(ctx), { action: 'approve', objectType: inst.document_type, objectId: inst.document_id, documentNo: inst.document_no, departmentId: inst.department_id, reason: input.comment, after: { step: mine.step_name, signature } });

  // Parallel group / step complete? Then advance.
  const open = await db('workflow.pending_step').where({ instance_id: instanceId, seq: mine.seq }).whereNull('completed_at').count({ n: '*' }).first();
  if (Number(open?.n ?? 0) > 0) return getInstance(db, instanceId);
  const next = await db('workflow.step').where({ route_id: inst.route_id }).where('seq', '>', mine.seq).min({ m: 'seq' }).first();
  if (next?.m != null) {
    await openSteps(db, { ...inst, current_seq: mine.seq }, next.m, snapMeta.involved ?? []);
    return getInstance(db, instanceId);
  }
  await db('workflow.instance').where({ id: instanceId }).update({ state: 'approved' });
  await postInstance(db, ctx, { ...inst, state: 'approved' }, mine);
  return getInstance(db, instanceId);
}

async function closeInstance(db: Db, inst: Record<string, any>, state: 'returned' | 'rejected' | 'cancelled', comment: string, ctx: Ctx) {
  await db('workflow.pending_step').where({ instance_id: inst.id }).whereNull('completed_at').update({ completed_at: db.fn.now() });
  await db('workflow.instance').where({ id: inst.id }).update({ state, finished_at: db.fn.now(), sla_paused_at: null, updated_at: db.fn.now() });
  await recordAudit(db, actorOf(ctx), { action: state === 'rejected' ? 'reject' : 'return', objectType: inst.document_type, objectId: inst.document_id, documentNo: inst.document_no, departmentId: inst.department_id, reason: comment });
  await mirror(db, inst as never, state, comment, ctx.user.id);
}

/** Final step done: run the document's post() in a savepoint; on failure return it to the last approver with the error. */
async function postInstance(db: Db, ctx: Ctx, inst: Record<string, any>, lastPending: Record<string, any>) {
  const h = getHandler(inst.document_type);
  try {
    await (db as any).transaction(async (sp: Db) => {
      if (h?.post) {
        const snap = await h.load(sp as never, inst.document_id).catch(() => ({ documentNo: inst.document_no, title: inst.title, initiatorId: inst.initiator_id, departmentId: inst.department_id }) as DocumentSnapshot);
        await h.post(sp as never, { ...snap, id: inst.document_id }, { ctx, instanceId: inst.id });
      }
    });
  } catch (err) {
    const msg = String((err as Error).message ?? err).slice(0, 500);
    await db('workflow.pending_step').where({ id: lastPending.id }).update({ completed_at: null, reminded_50_at: null, reminded_100_at: null });
    await db('workflow.instance').where({ id: inst.id }).update({ state: 'in_approval', post_error: msg, updated_at: db.fn.now() });
    await db('workflow.action').insert({ instance_id: inst.id, step_id: lastPending.step_id, seq: lastPending.seq, user_id: ctx.user.id, action: 'post_failed', comment: msg });
    await notify(db, { userIds: [ctx.user.id], eventType: 'approval_returned', vars: { actor: 'System', docType: await typeName(db, inst.document_type), docNo: inst.document_no, comment: `Posting failed: ${msg}` }, link: `/approvals/${inst.id}` });
    return;
  }
  // The module usually assigns the real number while posting: keep the approval record in step with it.
  // in a savepoint: a database error inside describe() must not abort the approval transaction
  const described = h?.describe ? await (db as any).transaction((sp: Db) => h.describe!(sp as never, inst.document_id)).catch(() => null) : null;
  if (described?.documentNo && described.documentNo !== inst.document_no) {
    await db('workflow.instance').where({ id: inst.id }).update({ document_no: described.documentNo });
    inst = { ...inst, document_no: described.documentNo };
  }
  await db('workflow.instance').where({ id: inst.id }).update({ state: 'posted', finished_at: db.fn.now(), post_error: null, updated_at: db.fn.now() });
  await db('workflow.action').insert({ instance_id: inst.id, user_id: ctx.user.id, action: 'post', ip: ctx.ip });
  await recordAudit(db, actorOf(ctx), { action: 'post', objectType: inst.document_type, objectId: inst.document_id, documentNo: inst.document_no, departmentId: inst.department_id });
  await mirror(db, inst as never, 'posted', undefined, ctx.user.id);
  if (!h?.announcesCompletion) await notify(db, { userIds: [inst.initiator_id], eventType: 'approval_posted', vars: { docType: await typeName(db, inst.document_type), docNo: inst.document_no }, link: `/approvals/${inst.id}` });
}

/** Initiator withdraws. Recall = back to draft; cancel = closed. Both only before the first approval. */
export async function withdraw(db: Db, ctx: Ctx, type: string, documentId: string, kind: 'recall' | 'cancel', comment?: string) {
  const inst = await db('workflow.instance').where({ document_type: type, document_id: documentId }).orderBy('started_at', 'desc').forUpdate().first();
  if (!inst) {
    if (kind === 'cancel') return { cancelled: true };
    throw notFound('Approval');
  }
  if (inst.initiator_id !== ctx.user.id) throw forbidden('Only the initiator can withdraw a request');
  if (!['in_approval', 'exception', 'returned'].includes(inst.state)) throw invalidState(`A ${inst.state} request cannot be withdrawn`);
  const approvals = await db('workflow.action').where({ instance_id: inst.id, action: 'approve' }).count({ n: '*' }).first();
  if (Number(approvals?.n ?? 0) > 0) throw invalidState('It already has an approval; ask the next approver to return it');
  await db('workflow.action').insert({ instance_id: inst.id, user_id: ctx.user.id, action: kind, comment: comment ?? null, ip: ctx.ip });
  if (inst.state === 'returned') {
    if (kind === 'cancel') {
      await db('workflow.instance').where({ id: inst.id }).update({ state: 'cancelled' });
      await mirror(db, inst as never, 'cancelled', comment, ctx.user.id);
    }
    return getInstance(db, inst.id);
  }
  await closeInstance(db, inst, kind === 'cancel' ? 'cancelled' : 'returned', comment ?? kind, ctx);
  return getInstance(db, inst.id);
}

export async function reverse(db: Db, ctx: Ctx, type: string, documentId: string, reason: string) {
  const inst = await db('workflow.instance').where({ document_type: type, document_id: documentId, state: 'posted' }).forUpdate().first();
  if (!inst) throw invalidState('Only a posted asset transaction can be reversed');
  const h = getHandler(type);
  if (!h?.reverse) throw badRequest(`${type} does not support reversal`);
  await (db as any).transaction(async (sp: Db) => h.reverse!(sp as never, documentId, { ctx, instanceId: inst.id, reason }));
  await db('workflow.instance').where({ id: inst.id }).update({ state: 'reversed', updated_at: db.fn.now() });
  await db('workflow.action').insert({ instance_id: inst.id, user_id: ctx.user.id, action: 'reverse', comment: reason, ip: ctx.ip });
  await recordAudit(db, actorOf(ctx), { action: 'reverse', objectType: type, objectId: documentId, documentNo: inst.document_no, departmentId: inst.department_id, reason });
  await mirror(db, inst as never, 'reversed', reason, ctx.user.id);
}

/** HAMU exception queue: nominate an approver when nobody is eligible. SoD still applies. */
export async function resolveException(db: Db, ctx: Ctx, instanceId: string, userId: string, note: string) {
  const inst = await lockInstance(db, instanceId);
  if (inst.state !== 'exception') throw invalidState('This request is not in the exception queue');
  const excluded = new Set([inst.initiator_id, ...(await priorActorIds(db, inst.id)), ...(((inst.snapshot as { involved?: string[] })?.involved) ?? [])]);
  if (excluded.has(userId)) throw sodViolation('That officer cannot approve this request (initiator or prior actor)');
  const target = await db('iam.users').where({ id: userId, status: 'active' }).first();
  if (!target) throw notFound('Approver');
  await db('workflow.pending_step').where({ instance_id: instanceId }).whereNull('completed_at').andWhereRaw('cardinality(eligible_user_ids) = 0').update({ eligible_user_ids: [userId] });
  await db('workflow.instance').where({ id: instanceId }).update({ state: 'in_approval' });
  await db('workflow.action').insert({ instance_id: instanceId, user_id: ctx.user.id, action: 'resolve_exception', comment: `${note} (assigned ${target.full_name})`, ip: ctx.ip });
  await audit(db, ctx, { action: 'configure', objectType: 'workflow_exception', objectId: instanceId, reason: note, after: { assigned: userId } });
  await notify(db, { userIds: [userId], eventType: 'approval_waiting', vars: { docType: await typeName(db, inst.document_type), docNo: inst.document_no, title: inst.title, initiator: await nameOf(db, inst.initiator_id), step: 'Assigned by exception queue', due: '' }, link: `/approvals/${instanceId}` });
}

// ── reads ───────────────────────────────────────────────────────────────────
/** `withDocument`: also build the document summary and type name (the approval detail screen); lists and action results skip that cost. */
export async function getInstance(db: Db, id: string, opts: { withDocument?: boolean } = {}) {
  const inst = await db('workflow.instance as i').join('workflow.route as r', 'r.id', 'i.route_id').join('iam.users as u', 'u.id', 'i.initiator_id')
    .where('i.id', id).first('i.*', 'r.name as route_name', 'u.full_name as initiator_name');
  if (!inst) throw notFound('Approval');
  const steps = await db('workflow.step').where({ route_id: inst.route_id }).orderBy(['seq', 'name']);
  const pending = await db('workflow.pending_step').where({ instance_id: id });
  const actions = await db('workflow.action as a').leftJoin('iam.users as u', 'u.id', 'a.user_id').leftJoin('iam.users as f', 'f.id', 'a.acting_for_user_id')
    .where('a.instance_id', id).orderBy('a.seq_no').select('a.*', 'u.full_name as user_name', 'f.full_name as acting_for_name');
  const eligibleIds = [...new Set(pending.flatMap((p) => p.eligible_user_ids as string[]))];
  const eligible = eligibleIds.length ? await db('iam.users').whereIn('id', eligibleIds).select('id', 'full_name') : [];
  const nameById = new Map(eligible.map((e) => [e.id as string, e.full_name as string]));
  const describe = opts.withDocument ? getHandler(inst.document_type)?.describe : undefined;
  // a savepoint, so a failing describe() cannot abort the caller's transaction
  const document = describe ? ((await (db as any).transaction((sp: Db) => describe(sp as never, inst.document_id)).catch(() => null)) ?? null) : null;
  return {
    id: inst.id, documentType: inst.document_type, documentId: inst.document_id, documentNo: document?.documentNo ?? inst.document_no, title: inst.title, state: inst.state,
    documentTypeName: opts.withDocument ? await typeName(db, inst.document_type) : undefined,
    // Where the document's supporting files are filed, so the approval screen can list them.
    attachmentOwnerType: opts.withDocument ? attachmentOwnerOf(inst.document_type) : undefined,
    document: document ? { details: document.details ?? [], lines: document.lines ?? null } : null,
    routeName: inst.route_name, routeVersion: inst.route_version, currentSeq: inst.current_seq, initiatorId: inst.initiator_id, initiatorName: inst.initiator_name,
    departmentId: inst.department_id, amount: inst.amount, postError: inst.post_error, startedAt: inst.started_at, finishedAt: inst.finished_at, slaPaused: !!inst.sla_paused_at,
    steps: steps.map((s) => {
      const p = pending.find((x) => x.step_id === s.id);
      const done = actions.find((a) => a.step_id === s.id && a.action === 'approve');
      return {
        id: s.id, seq: s.seq, name: s.name, actionKind: s.action_kind, roles: s.approver_roles, slaHours: s.sla_hours, canReturn: s.can_return, esignRequired: s.esign_required,
        status: done ? 'done' : p && !p.completed_at ? 'open' : 'waiting',
        eligible: p && !p.completed_at ? (p.eligible_user_ids as string[]).map((i) => ({ id: i, name: nameById.get(i) ?? '' })) : [],
        openedAt: p?.opened_at ?? null, dueAt: p?.due_at ?? null,
      };
    }),
    timeline: actions.map((a) => ({ id: a.id, at: a.created_at, action: a.action, comment: a.comment, userId: a.user_id, userName: a.user_name, actingForName: a.acting_for_name, stepId: a.step_id, signature: a.signature_hash })),
  };
}

export async function instanceForDocument(db: Db, type: string, documentId: string) {
  const i = await db('workflow.instance').where({ document_type: type, document_id: documentId }).orderBy('started_at', 'desc').first('id');
  return i ? getInstance(db, i.id) : null;
}

export async function allInstancesForDocument(db: Db, type: string, documentId: string) {
  const rows = await db('workflow.instance').where({ document_type: type, document_id: documentId }).orderBy('started_at').select('id');
  return Promise.all(rows.map((r) => getInstance(db, r.id)));
}

export interface InboxQuery { type?: string; departmentId?: string; minAmount?: string; maxAmount?: string; page: number; pageSize: number }

export async function inbox(db: Db, ctx: Ctx, q: InboxQuery) {
  const base = db('workflow.pending_step as p').join('workflow.instance as i', 'i.id', 'p.instance_id').join('workflow.step as s', 's.id', 'p.step_id').join('iam.users as u', 'u.id', 'i.initiator_id')
    .whereNull('p.completed_at').whereRaw('? = ANY (p.eligible_user_ids)', [ctx.user.id]).where('i.state', 'in_approval')
    .modify((qb) => {
      if (q.type) qb.where('i.document_type', q.type);
      if (q.departmentId) qb.where('i.department_id', q.departmentId);
      if (q.minAmount) qb.where('i.amount', '>=', q.minAmount);
      if (q.maxAmount) qb.where('i.amount', '<=', q.maxAmount);
    });
  const [{ count }] = (await base.clone().count({ count: '*' })) as { count: string }[];
  const rows: any[] = await base.clone().orderBy('p.opened_at').limit(q.pageSize).offset((q.page - 1) * q.pageSize)
    .select('i.id as instance_id', 'i.document_type', 'i.document_id', 'i.document_no', 'i.title', 'i.amount', 'i.department_id', 'i.initiator_id', 'u.full_name as initiator_name', 's.name as step_name', 's.action_kind', 'p.opened_at', 'p.due_at');
  return { rows: rows.map((r) => ({ ...r, overdue: new Date(r.due_at).getTime() < Date.now(), ageHours: Math.round((Date.now() - new Date(r.opened_at).getTime()) / 3600_000) })), total: Number(count) };
}

export async function submissions(db: Db, ctx: Ctx, q: { state?: string; page: number; pageSize: number }) {
  const base = db('workflow.instance as i').where('i.initiator_id', ctx.user.id).modify((qb) => q.state && qb.where('i.state', q.state));
  const [{ count }] = (await base.clone().count({ count: '*' })) as { count: string }[];
  const rows = await base.clone().orderBy('i.started_at', 'desc').limit(q.pageSize).offset((q.page - 1) * q.pageSize).select('i.id', 'i.document_type', 'i.document_id', 'i.document_no', 'i.title', 'i.state', 'i.amount', 'i.started_at', 'i.finished_at', 'i.post_error');
  return { rows, total: Number(count) };
}

export async function exceptions(db: Db) {
  return db('workflow.instance as i').join('iam.users as u', 'u.id', 'i.initiator_id').where('i.state', 'exception').orderBy('i.started_at')
    .select('i.id', 'i.document_type', 'i.document_no', 'i.title', 'i.department_id', 'i.amount', 'i.started_at', 'u.full_name as initiator_name');
}

/** Approvals turnaround + SLA breaches (report). */
export async function turnaround(db: Db) {
  const r = await db.raw(`
    SELECT i.document_type, count(*)::int AS total,
           count(*) FILTER (WHERE i.state = 'posted')::int AS posted,
           count(*) FILTER (WHERE i.state IN ('in_approval','exception'))::int AS open,
           round(avg(extract(epoch FROM (i.finished_at - i.started_at)) / 3600) FILTER (WHERE i.state = 'posted'), 1) AS avg_hours_to_post,
           count(*) FILTER (WHERE EXISTS (SELECT 1 FROM workflow.pending_step p WHERE p.instance_id = i.id AND p.completed_at IS NULL AND p.due_at < now()))::int AS overdue
    FROM workflow.instance i GROUP BY i.document_type ORDER BY i.document_type`);
  return r.rows;
}

// ── SLA jobs ────────────────────────────────────────────────────────────────
export async function processSla(db: Db): Promise<{ reminded: number; escalated: number }> {
  const open = await db('workflow.pending_step as p').join('workflow.instance as i', 'i.id', 'p.instance_id').join('workflow.step as s', 's.id', 'p.step_id')
    .whereNull('p.completed_at').where('i.state', 'in_approval').whereNull('i.sla_paused_at')
    .select('p.*', 'i.document_type', 'i.document_no', 'i.initiator_id', 's.sla_hours', 's.name as step_name');
  if (!open.length) return { reminded: 0, escalated: 0 };
  const holidays = await loadHolidays(db, new Date(Date.now() - 120 * 86400_000), new Date());
  let reminded = 0;
  let escalated = 0;
  for (const p of open) {
    const hours = workingHoursBetween(new Date(p.opened_at), new Date(), holidays) - p.paused_seconds / 3600;
    const pct = (hours / p.sla_hours) * 100;
    const vars = { docType: await typeName(db, p.document_type), docNo: p.document_no, step: p.step_name, since: eatStamp(p.opened_at) };
    if (pct >= 50 && !p.reminded_50_at) {
      await notify(db, { userIds: p.eligible_user_ids, eventType: 'approval_reminder', vars: { ...vars, percent: 50 }, link: `/approvals/${p.instance_id}`, dedupeKey: `r50-${p.id}` });
      await db('workflow.pending_step').where({ id: p.id }).update({ reminded_50_at: db.fn.now() });
      reminded++;
    }
    if (pct >= 100 && !p.reminded_100_at) {
      await notify(db, { userIds: p.eligible_user_ids, eventType: 'approval_reminder', vars: { ...vars, percent: 100 }, link: `/approvals/${p.instance_id}`, dedupeKey: `r100-${p.id}` });
      await db('workflow.pending_step').where({ id: p.id }).update({ reminded_100_at: db.fn.now() });
      reminded++;
    }
    if (pct >= 200 && !p.escalated_at) {
      // escalate to the approver's supervisor role (AMU) and HAMU
      const sup = await usersWithRoles(db, ['HAMU', 'AMUO']);
      await notify(db, { userIds: [...sup.filter((s) => !p.eligible_user_ids.includes(s) && s !== p.initiator_id)], eventType: 'approval_escalated', vars, link: `/approvals/${p.instance_id}`, dedupeKey: `esc-${p.id}` });
      await db('workflow.pending_step').where({ id: p.id }).update({ escalated_at: db.fn.now() });
      await db('workflow.action').insert({ instance_id: p.instance_id, step_id: p.step_id, seq: p.seq, user_id: p.initiator_id, action: 'escalate', comment: `SLA ${Math.round(pct)}%` });
      escalated++;
    }
  }
  return { reminded, escalated };
}
