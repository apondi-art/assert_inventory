/**
 * KatIMS — Approval Workflow Engine Stubs (Kisumu County IAMS · Section 6)
 * ─────────────────────────────────────────────────────────────────────────────
 * One generic engine runs every approval in the system:
 *   asset transactions, stock issues, GRNs, variances, rate changes, imports.
 *
 * HOW WYCLIFFE AND HILLARY USE THIS:
 *   Every transaction they build must go through this engine.
 *   They call the functions below — never write their own approval logic.
 *
 * Example (assets module — registering an asset):
 *   import { submitDocument, getWorkflowStatus } from '../services/workflow.js';
 *   await submitDocument({ type: 'REG', id: assetId, submittedBy: user.id });
 *
 * Example (inventory module — posting a GRN):
 *   import { approveStep } from '../services/workflow.js';
 *   await approveStep({ instanceId, stepId, userId: user.id, comment: 'Goods verified' });
 *
 * The function signatures will NEVER change — only the internal logic fills in later.
 * ─────────────────────────────────────────────────────────────────────────────
 */

// ─── 1. Document types (one for every transaction in the spec) ───────────────
//
// Asset transactions (Section 5)
// Inventory transactions (Procurement guide Section 5)
//
export type DocumentType =
  // Asset transactions
  | 'REG'   // Register new asset
  | 'OPN'   // Opening balance (migration)
  | 'TIN'   // Transfer in / donation received
  | 'CAP'   // Capitalise WIP
  | 'MOV'   // Internal movement
  | 'TRF'   // Interdepartmental transfer
  | 'ASG'   // Assign / reassign custodian
  | 'HOV'   // Handover (staff exit)
  | 'SGO'   // Equipment sign-out
  | 'SGI'   // Equipment sign-in (return)
  | 'VER'   // Physical verification / condition update
  | 'MNT'   // Major maintenance
  | 'RMN'   // Routine maintenance log
  | 'DEP'   // Depreciation run
  | 'RVL'   // Revaluation
  | 'IMP'   // Impairment / reversal
  | 'RCL'   // Reclassify
  | 'OWN'   // Change owning department
  | 'AMD'   // Amend approved record
  | 'REV'   // Reverse a posted transaction
  | 'DSP'   // Disposal
  | 'LOS'   // Loss / theft / write-off
  | 'FND'   // Asset found / recovered
  | 'LSE'   // Lease in / lease out
  | 'TAG'   // Tag issue / reprint
  // WIP transactions (Section 11.2)
  | 'WOP'   // Open WIP project
  | 'WCO'   // WIP cost posting
  | 'WMI'   // Materials issued to project
  | 'WVR'   // Contract variation
  | 'WPR'   // Progress update
  | 'WST'   // Mark WIP stalled
  | 'WRS'   // Resume stalled WIP
  | 'WRL'   // Retention release
  | 'WIM'   // Impair / write off abandoned WIP
  | 'WTR'   // Transfer cost between WIP projects
  // Inventory transactions (Procurement guide Section 5)
  | 'OPB'   // Opening stock balance
  | 'GRN'   // Goods received note
  | 'RTS'   // Return to supplier
  | 'DON'   // Donated goods received
  | 'REQ'   // Store requisition
  | 'ISS'   // Issue against requisition
  | 'TRO'   // Inter-store transfer out
  | 'TRI'   // Inter-store transfer receive
  | 'CON'   // Consumption / issue to user
  | 'RTN'   // Return to store
  | 'ADJ'   // Stock adjustment
  | 'EXP'   // Expired / damaged to quarantine
  | 'STK'   // Stock-take
  | 'KIT';  // Assemble / break kit

// ─── 2. Document and workflow states ─────────────────────────────────────────

export type DocumentState =
  | 'draft'        // Created, not yet submitted
  | 'submitted'    // Submitted for approval
  | 'in_approval'  // Moving through approval steps
  | 'approved'     // All steps approved; ready to post
  | 'posted'       // Financially posted; immutable
  | 'returned'     // Sent back to initiator with comments
  | 'rejected'     // Closed; cannot be resubmitted
  | 'cancelled'    // Withdrawn by initiator before first approval
  | 'reversed';    // A reversal (REV) has been posted against this document

// ─── 3. Core data shapes ─────────────────────────────────────────────────────

export interface WorkflowDocument {
  id:           string;        // UUID of the transaction record
  type:         DocumentType;
  state:        DocumentState;
  created_by:   string;        // user id of the initiator
  department_id?: string;      // owning department (for scope)
}

export interface WorkflowInstance {
  id:              string;     // UUID of the workflow instance
  document_type:   DocumentType;
  document_id:     string;
  route_id:        string;     // which approval route is being followed
  route_version:   number;     // frozen at submit time (Section 6)
  current_step:    number;     // step sequence number
  state:           DocumentState;
  started_at:      Date;
  finished_at?:    Date;
  prior_actor_ids: string[];   // everyone who has already acted (for SoD checks)
}

export interface WorkflowStep {
  id:            string;
  route_id:      string;
  sequence:      number;       // 1, 2, 3 …
  label:         string;       // e.g. "Departmental Accounting Officer approval"
  approver_role: string;       // role code from permissions.ts
  approver_scope: 'county' | 'own_department' | 'own_store' | 'named_user';
  action_label:  string;       // "Approve" | "Endorse" | "Accept" | "Validate and post"
  sla_hours:     number;       // working hours before escalation
  can_return:    boolean;      // step can send back to initiator
  can_edit:      boolean;      // approver can edit draft fields
  esignature_required: boolean;
}

export interface WorkflowAction {
  instance_id:   string;
  step_id:       string;
  user_id:       string;
  acting_for?:   string;       // delegation: "acting for" this user
  action:        'approve' | 'reject' | 'return' | 'request_info' | 'recall';
  comment?:      string;       // required for reject and return
  signature_hash?: string;     // SHA-256 of document snapshot + user + time + IP
  ip?:           string;
  device?:       string;
  timestamp:     Date;
}

// ─── 4. Inputs for each workflow operation ───────────────────────────────────

export interface SubmitInput {
  type:          DocumentType;
  documentId:    string;
  submittedBy:   string;       // user id
  departmentId?: string;
  meta?: {
    amount?:     number;       // used by threshold rules to pick the right route
    assetClass?: string;       // e.g. 'MV', 'BLDG' — used to pick route for class-specific approvals
  };
}

export interface ApproveStepInput {
  instanceId:    string;
  stepId:        string;
  userId:        string;
  actingFor?:    string;       // if acting under delegation
  comment?:      string;
  signaturePin?: string;       // re-authenticated PIN for e-signature steps
}

export interface ReturnInput {
  instanceId:    string;
  stepId:        string;
  userId:        string;
  comment:       string;       // required — reason must be given
}

export interface RejectInput {
  instanceId:    string;
  stepId:        string;
  userId:        string;
  comment:       string;       // required
}

export interface CancelInput {
  documentType:  DocumentType;
  documentId:    string;
  cancelledBy:   string;
  comment?:      string;
}

export interface ReverseInput {
  documentType:  DocumentType;
  documentId:    string;
  reversedBy:    string;
  comment:       string;       // required — reason for reversal
  periodId:      string;       // must be an open period
}

// ─── 5. Workflow engine functions (STUBS) ────────────────────────────────────
//
// All stubs return a resolved promise so code that calls them compiles and runs today.
// Replace each body with real logic as the engine is built.
//

/**
 * Submit a document for approval.
 * Selects the matching route, freezes it on the instance, opens step 1.
 * Returns the new workflow instance.
 */
export const submitDocument = async (
  input: SubmitInput
): Promise<WorkflowInstance> => {
  // STUB — real implementation: look up route, create instance, open step 1
  console.log('[workflow.stub] submitDocument', input.type, input.documentId);
  return {
    id:              'stub-instance-id',
    document_type:   input.type,
    document_id:     input.documentId,
    route_id:        'stub-route-id',
    route_version:   1,
    current_step:    1,
    state:           'submitted',
    started_at:      new Date(),
    prior_actor_ids: [input.submittedBy],
  };
};

/**
 * Approve the current step.
 * Advances to the next step, or moves the document to 'approved' if it was the last step.
 * Triggers posting if the step is a "validate and post" step.
 */
export const approveStep = async (
  input: ApproveStepInput
): Promise<WorkflowInstance> => {
  // STUB — real implementation: check SoD, record action, advance step
  console.log('[workflow.stub] approveStep', input.instanceId, input.userId);
  return {
    id:              input.instanceId,
    document_type:   'REG',
    document_id:     'stub-doc-id',
    route_id:        'stub-route-id',
    route_version:   1,
    current_step:    2,
    state:           'in_approval',
    started_at:      new Date(),
    prior_actor_ids: [input.userId],
  };
};

/**
 * Return a document to the initiator with comments.
 * State goes back to 'returned'; initiator sees the comment and can edit and resubmit.
 */
export const returnDocument = async (
  input: ReturnInput
): Promise<WorkflowInstance> => {
  // STUB — real implementation: set state to returned, notify initiator
  console.log('[workflow.stub] returnDocument', input.instanceId, input.comment);
  return {
    id:              input.instanceId,
    document_type:   'REG',
    document_id:     'stub-doc-id',
    route_id:        'stub-route-id',
    route_version:   1,
    current_step:    0,
    state:           'returned',
    started_at:      new Date(),
    prior_actor_ids: [input.userId],
  };
};

/**
 * Reject a document. State goes to 'rejected' — cannot be resubmitted.
 * Reason is mandatory.
 */
export const rejectDocument = async (
  input: RejectInput
): Promise<WorkflowInstance> => {
  // STUB — real implementation: set state to rejected, notify initiator
  console.log('[workflow.stub] rejectDocument', input.instanceId, input.comment);
  return {
    id:              input.instanceId,
    document_type:   'REG',
    document_id:     'stub-doc-id',
    route_id:        'stub-route-id',
    route_version:   1,
    current_step:    0,
    state:           'rejected',
    started_at:      new Date(),
    prior_actor_ids: [input.userId],
  };
};

/**
 * Cancel a document before the first approval.
 * Only the initiator can cancel.
 */
export const cancelDocument = async (
  input: CancelInput
): Promise<{ success: boolean }> => {
  // STUB — real implementation: check state is draft or submitted, set to cancelled
  console.log('[workflow.stub] cancelDocument', input.documentType, input.documentId);
  return { success: true };
};

/**
 * Reverse a posted document.
 * Creates equal and opposite ledger entries in the current open period.
 * Requires HAMU approval.
 */
export const reverseDocument = async (
  input: ReverseInput
): Promise<{ reversalDocumentId: string }> => {
  // STUB — real implementation: create REV transaction, link it, submit for approval
  console.log('[workflow.stub] reverseDocument', input.documentType, input.documentId);
  return { reversalDocumentId: 'stub-reversal-id' };
};

/**
 * Get the current workflow status of a document.
 * Returns the instance with the step timeline.
 */
export const getWorkflowStatus = async (
  documentType: DocumentType,
  documentId: string
): Promise<WorkflowInstance | null> => {
  // STUB — real implementation: look up instance + steps + actions
  console.log('[workflow.stub] getWorkflowStatus', documentType, documentId);
  return null;
};

/**
 * Get the list of users eligible to act on the current step of an instance.
 * Excludes the initiator and anyone who already acted (SoD).
 * If no eligible approver exists, returns an empty array — the calling code
 * must route to HAMU's exception queue.
 */
export const getEligibleApprovers = async (
  instanceId: string
): Promise<Array<{ id: string; full_name: string; role: string }>> => {
  // STUB — real implementation: resolve role + scope, filter out prior actors
  console.log('[workflow.stub] getEligibleApprovers', instanceId);
  return [];
};

/**
 * Check whether a document can transition to a given state.
 * Use this before showing action buttons in the UI.
 *
 * Example:
 *   canTransition('draft', 'submitted')   → true
 *   canTransition('posted', 'draft')      → false
 */
export const canTransition = (
  currentState: DocumentState,
  targetState: DocumentState
): boolean => {
  const allowed: Record<DocumentState, DocumentState[]> = {
    draft:       ['submitted', 'cancelled'],
    submitted:   ['in_approval', 'returned', 'cancelled'],
    in_approval: ['in_approval', 'approved', 'returned', 'rejected'],
    approved:    ['posted', 'returned'],
    posted:      ['reversed'],
    returned:    ['submitted', 'cancelled'],
    rejected:    [],
    cancelled:   [],
    reversed:    [],
  };
  return allowed[currentState]?.includes(targetState) ?? false;
};
