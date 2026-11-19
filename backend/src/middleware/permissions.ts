/**
 * Permission helpers — PR #1 API preserved, now backed by the database matrix.
 *
 * Every `canX(user)` answers "does any of the user's roles hold this permission key?" against
 * the live role matrix (iam.role_permissions, edited by the Head of AMU). They ignore scope;
 * for department / store / own-record checks call `can(user, key, { departmentId })` from
 * modules/iam/permissions.ts, or declare `permission:` on the route (modules/../http.ts).
 */
import { Role, RoleCode, RoleInfo, ROLE_CODES } from '../contracts/roles.js';
import { roleHas, can, assertCan, scopeFor } from '../modules/iam/permissions.js';

export { Role, RoleInfo, ROLE_CODES, can, assertCan, scopeFor };
export type { RoleCode };

export interface PermissionUser {
  id: string;
  roles: RoleCode[];
  department_id?: string;
  store_ids?: string[];
}

const anyRole = (key: string) => (user: PermissionUser): boolean => user.roles.some((r) => roleHas(r, key));

// Organisation, users, matrix
export const canConfigureOrgStructure = anyRole('core.org.configure');
export const canCreateCodeTableEntries = anyRole('core.code_table.create');
export const canManageUsers = anyRole('iam.user.configure');
export const canViewPermissionMatrix = anyRole('iam.matrix.view');
export const canEditPermissionMatrix = anyRole('iam.matrix.configure');

// Assets
export const canViewAsset = anyRole('assets.asset.view');
export const canRegisterAsset = anyRole('assets.registration.create');
export const canPostAssetRegistration = anyRole('assets.registration.validate_post');
export const canApproveAssetRegistration = anyRole('assets.registration.approve');
export const canInitiateInternalMovement = anyRole('assets.movement.create');
export const canApproveInternalMovement = anyRole('assets.movement.approve');
export const canInitiateTransfer = anyRole('assets.transfer.create');
export const canApproveTransfer = anyRole('assets.transfer.approve');
export const canAssignCustodian = anyRole('assets.custody.create');
export const canAcknowledgeAssignment = anyRole('assets.custody.acknowledge');
export const canInitiateSignOut = anyRole('assets.signout.create');
export const canVerifyAsset = anyRole('assets.verification.create');
export const canReportFault = anyRole('assets.verification.report_fault');
export const canGenerateTags = anyRole('assets.tag.create');
export const canRequestTagReprint = anyRole('assets.tag.request_reprint');

// Valuation
export const canSetDepreciationRates = anyRole('valuation.rate.create');
export const canApproveDepreciationRates = anyRole('valuation.rate.approve');
export const canInitiateRevaluation = anyRole('valuation.revaluation.create');
export const canPostRevaluation = anyRole('valuation.revaluation.validate_post');
export const canRunDepreciationBatch = anyRole('valuation.depreciation.validate_post');

// Disposal and losses
export const canInitiateDisposal = anyRole('assets.disposal.create');
export const canEndorseDisposal = anyRole('assets.disposal.endorse');
export const canStatutoryApproveDisposal = anyRole('assets.disposal.statutory_approve');
export const canPostDisposal = anyRole('assets.disposal.validate_post');
export const canReportLoss = anyRole('assets.loss.create');
export const canApproveLoss = anyRole('assets.loss.approve');

// Projects and registers
export const canInitiateWIP = anyRole('projects.wip.create');
export const canApproveCapitalisation = anyRole('projects.capitalisation.approve');
export const canPostCapitalisation = anyRole('projects.capitalisation.validate_post');
export const canCreateFinancialEntry = anyRole('registers.financial.create');
export const canApproveFinancialEntry = anyRole('registers.financial.approve');
export const canManageLegalRegisters = anyRole('registers.legal.create');
export const canClosePeriod = anyRole('core.period.close');

// Inventory
export const canPostGRN = anyRole('inventory.grn.validate_post');
export const canPostDepartmentGRN = anyRole('inventory.dept_grn.validate_post');
export const canRaiseRequisition = anyRole('inventory.requisition.create');
export const canReviewRequisition = anyRole('inventory.requisition.approve');
export const canIssueStock = anyRole('inventory.issue.validate_post');
export const canConfirmStockReceipt = anyRole('inventory.receipt.approve');
export const canPostStockAdjustment = anyRole('inventory.adjustment.create');
export const canApproveStockAdjustment = anyRole('inventory.adjustment.approve');
export const canManageStockTake = anyRole('inventory.stocktake.create');
export const canApproveStockTakeVariance = anyRole('inventory.stocktake.approve');
export const canWriteOffStock = anyRole('inventory.writeoff.create');

// Imports, exports, reports
export const canImport = anyRole('imports.batch.create');
export const canCommitImport = anyRole('imports.batch.validate_post');
export const canExport = anyRole('reporting.dataset.export');
export const canPublishTreasuryPack = anyRole('reporting.treasury.approve');
export const canViewDashboards = anyRole('reporting.dashboard.view');

// Audit
export const canViewAuditTrail = anyRole('audit.event.view');
export const canViewTechnicalLogs = anyRole('audit.technical.view');

// Segregation of duties helpers (the workflow engine enforces these; exported for module checks)
export const isSamePersonAsInitiator = (approvingUserId: string, initiatorUserId: string): boolean => approvingUserId === initiatorUserId;
export const hasAlreadyActedOnDocument = (userId: string, priorActorIds: string[]): boolean => priorActorIds.includes(userId);
