/**
 * Approval workflow — public API for modules (PR #1 signatures preserved).
 * The engine lives in modules/workflow. These wrappers keep the function names and
 * argument shapes that Dev B / Dev C already code against; they look up the acting
 * user and call the real engine.
 *
 * New modules should prefer `registerDocumentType()` (modules/workflow/registry.ts) so the
 * engine can load, route and post their documents.
 */
import { db } from '../platform/db.js';
import { badRequest } from '../platform/errors.js';
import type { Ctx } from '../platform/context.js';
import { loadAuthUser } from '../modules/iam/user-loader.js';
import * as engine from '../modules/workflow/engine.js';

export { registerDocumentType } from '../modules/workflow/registry.js';
export type { DocumentHandler, DocumentSnapshot } from '../modules/workflow/registry.js';

export type DocumentType = string;
export type DocumentState = 'draft' | 'submitted' | 'in_approval' | 'approved' | 'posted' | 'returned' | 'rejected' | 'cancelled' | 'reversed';

export interface WorkflowInstance {
  id: string;
  document_type: DocumentType;
  document_id: string;
  route_id: string;
  route_version: number;
  current_step: number;
  state: DocumentState;
  started_at: Date;
  finished_at?: Date;
  prior_actor_ids: string[];
}

export interface SubmitInput {
  type: DocumentType;
  documentId: string;
  submittedBy: string;
  departmentId?: string;
  meta?: { amount?: number | string; assetClass?: string };
}
export interface ApproveStepInput { instanceId: string; stepId: string; userId: string; actingFor?: string; comment?: string; signaturePin?: string }
export interface ReturnInput { instanceId: string; stepId: string; userId: string; comment: string }
export interface RejectInput { instanceId: string; stepId: string; userId: string; comment: string }
export interface CancelInput { documentType: DocumentType; documentId: string; cancelledBy: string; comment?: string }
export interface ReverseInput { documentType: DocumentType; documentId: string; reversedBy: string; comment: string; periodId: string }

async function ctxFor(userId: string): Promise<Ctx> {
  const user = await loadAuthUser(db, userId);
  if (!user) throw badRequest('Unknown user');
  return { user, sessionId: '', requestId: '', ip: '', userAgent: 'service', stepUpValid: true };
}

const toLegacy = (i: Awaited<ReturnType<typeof engine.getInstance>>): WorkflowInstance => ({
  id: i.id, document_type: i.documentType, document_id: i.documentId, route_id: '', route_version: i.routeVersion, current_step: i.currentSeq ?? 0,
  state: i.state === 'exception' ? 'in_approval' : (i.state as DocumentState), started_at: i.startedAt, finished_at: i.finishedAt ?? undefined,
  prior_actor_ids: [...new Set(i.timeline.map((t) => t.userId))],
});

export const submitDocument = async (input: SubmitInput): Promise<WorkflowInstance> => {
  const ctx = await ctxFor(input.submittedBy);
  const i = await db.transaction((trx) => engine.submit(trx, ctx, input.type, input.documentId, {
    departmentId: input.departmentId ?? null,
    amount: input.meta?.amount !== undefined ? String(input.meta.amount) : undefined,
    attrs: input.meta?.assetClass ? { assetClass: input.meta.assetClass } : undefined,
  }));
  return toLegacy(i);
};

export const approveStep = async (input: ApproveStepInput): Promise<WorkflowInstance> => {
  const ctx = await ctxFor(input.userId);
  return toLegacy(await db.transaction((trx) => engine.act(trx, ctx, input.instanceId, { action: 'approve', comment: input.comment, stepId: input.stepId })));
};
export const returnDocument = async (input: ReturnInput): Promise<WorkflowInstance> => {
  const ctx = await ctxFor(input.userId);
  return toLegacy(await db.transaction((trx) => engine.act(trx, ctx, input.instanceId, { action: 'return', comment: input.comment, stepId: input.stepId })));
};
export const rejectDocument = async (input: RejectInput): Promise<WorkflowInstance> => {
  const ctx = await ctxFor(input.userId);
  return toLegacy(await db.transaction((trx) => engine.act(trx, ctx, input.instanceId, { action: 'reject', comment: input.comment, stepId: input.stepId })));
};
export const cancelDocument = async (input: CancelInput): Promise<{ success: boolean }> => {
  const ctx = await ctxFor(input.cancelledBy);
  await db.transaction((trx) => engine.withdraw(trx, ctx, input.documentType, input.documentId, 'cancel', input.comment));
  return { success: true };
};
export const reverseDocument = async (input: ReverseInput): Promise<{ reversalDocumentId: string }> => {
  const ctx = await ctxFor(input.reversedBy);
  await db.transaction((trx) => engine.reverse(trx, ctx, input.documentType, input.documentId, input.comment));
  return { reversalDocumentId: input.documentId };
};
export const getWorkflowStatus = async (documentType: DocumentType, documentId: string): Promise<WorkflowInstance | null> => {
  const i = await engine.instanceForDocument(db, documentType, documentId);
  return i ? toLegacy(i) : null;
};
export const getEligibleApprovers = async (instanceId: string): Promise<Array<{ id: string; full_name: string; role: string }>> => {
  const i = await engine.getInstance(db, instanceId);
  const open = i.steps.filter((s) => s.status === 'open');
  return open.flatMap((s) => s.eligible.map((e) => ({ id: e.id, full_name: e.name, role: s.roles[0] ?? '' })));
};

export const canTransition = (currentState: DocumentState, targetState: DocumentState): boolean => {
  const allowed: Record<DocumentState, DocumentState[]> = {
    draft: ['submitted', 'cancelled'],
    submitted: ['in_approval', 'returned', 'cancelled'],
    in_approval: ['in_approval', 'approved', 'returned', 'rejected'],
    approved: ['posted', 'returned'],
    posted: ['reversed'],
    returned: ['submitted', 'cancelled'],
    rejected: [],
    cancelled: [],
    reversed: [],
  };
  return allowed[currentState]?.includes(targetState) ?? false;
};
