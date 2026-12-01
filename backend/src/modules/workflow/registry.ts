import type { Db, Trx } from '../../platform/db.js';
import type { Ctx } from '../../platform/context.js';

/** What the engine needs to know about a document to route and sign it. */
export interface DocumentSnapshot {
  documentNo: string;
  title: string;
  initiatorId: string;
  departmentId: string | null;
  receivingDepartmentId?: string | null;
  /** Total value; picks threshold routes (e.g. disposals above a set NBV add the Accounting Officer). */
  amount?: string | null;
  /** Free attributes route conditions can match: assetClass, storeId ... */
  attrs?: Record<string, unknown>;
  /** Users who may not approve: custodian, borrower, imprest holder (guide §4 SoD). */
  involvedUserIds?: string[];
  /** The full document content; its hash becomes the e-signature. */
  data?: unknown;
}

/** What an approver sees about a document: its current number and a readable summary. No state restrictions: works for posted documents too. */
export interface DocumentDescription {
  /** The real document number once the module has assigned one (usually at posting). */
  documentNo?: string;
  title?: string;
  details?: { label: string; value: string }[];
  lines?: { columns: string[]; rows: string[][] };
}

export type WorkflowState = 'in_approval' | 'approved' | 'posted' | 'returned' | 'rejected' | 'cancelled' | 'reversed' | 'exception';

export interface PostContext {
  ctx: Ctx;
  instanceId: string;
}

/**
 * Modules (Dev B / Dev C) register one handler per document type. The engine owns routing,
 * approvals, SoD, SLAs and signatures; the module owns the document table and what posting means.
 */
export interface DocumentHandler {
  code: string;
  name: string;
  module: string;
  /** e.g. 'assets.registration' → step permissions assets.registration.approve / .validate_post */
  permissionPrefix: string;
  /** The module tells the initiator itself when the request completes, so the engine's "posted" message is not sent. */
  announcesCompletion?: boolean;
  /** Load the document in the caller's transaction. Throw if it is not in a submittable state. */
  load(trx: Trx, id: string): Promise<DocumentSnapshot>;
  /** Readable summary for the approval screen; also supplies the real document number once posted. */
  describe?(trx: Trx, id: string): Promise<DocumentDescription | null>;
  /**
   * Run when the final approval lands, INSIDE a savepoint. Lock the rows you touch, write the
   * ledger entries, update projections. Throw to send the document back to the last approver.
   */
  post?(trx: Trx, snapshot: DocumentSnapshot & { id: string }, p: PostContext): Promise<void>;
  /** Mirror state onto the document row (Draft on return, Rejected, Posted ...). */
  onState?(trx: Trx, id: string, state: WorkflowState, info: { instanceId: string; comment?: string; actorId?: string }): Promise<void>;
  /** Create equal and opposite entries for a posted document. */
  reverse?(trx: Trx, id: string, p: PostContext & { reason: string }): Promise<void>;
}

const handlers = new Map<string, DocumentHandler>();

export function registerDocumentType(h: DocumentHandler): void {
  handlers.set(h.code, h);
}
export const getHandler = (code: string): DocumentHandler | undefined => handlers.get(code);
export const registeredTypes = (): DocumentHandler[] => [...handlers.values()];

export async function syncDocumentTypes(db: Db): Promise<void> {
  for (const h of handlers.values()) {
    await db('workflow.document_type').insert({ code: h.code, name: h.name, module: h.module, permission_prefix: h.permissionPrefix })
      .onConflict('code').merge({ module: h.module, permission_prefix: h.permissionPrefix }); // the plain-language name set by the County/seed is never overwritten by a module
  }
}
