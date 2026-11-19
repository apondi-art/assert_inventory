/**
 * Permission catalogue and the DEFAULT role matrix (Developer Guide §4, Roles chart).
 *
 * Keys follow `module.object.action`. The catalogue is seeded from this file;
 * the matrix is DATA in the database (iam.role_permissions) that the Head of AMU
 * edits through a maker-checker change request. This file only supplies the
 * initial grants. Dev B / Dev C: add your keys to `GRANTS`; they appear in the
 * matrix screen after the next seed.
 */
import { Role, RoleCode, ROLE_CODES } from './roles.js';

type R = RoleCode;
const { HAMU, AMUO, DACO, DASO, VAL, MSK, DSK, CUST, PROC, FACC, IA, DF, CECM, GOV, ICT } = Role;

const ALL_BUT_ICT = ROLE_CODES.filter((r) => r !== ICT);
const READERS = [HAMU, AMUO, IA, DF] as R[];

/** permission key -> roles granted by default */
export const GRANTS: Record<string, R[]> = {
  // ── core: org, code tables, periods, number series ──
  'core.org.view': ROLE_CODES,
  'core.org.create': [HAMU, AMUO],
  'core.org.configure': [HAMU],
  'core.code_table.view': ROLE_CODES,
  'core.code_table.create': [HAMU, AMUO],
  'core.code_table.configure': [HAMU],
  'core.period.view': ALL_BUT_ICT,
  'core.period.configure': [HAMU],
  'core.period.close': [HAMU, FACC],
  'core.series.view': [HAMU, AMUO],
  'core.series.configure': [HAMU],

  // ── iam ──
  'iam.user.view': [HAMU, AMUO, DACO, IA, DF, ICT],
  'iam.user.request': [DACO, DASO],
  'iam.user.create': [HAMU],
  'iam.user.configure': [HAMU],
  'iam.user.reset_mfa': [HAMU, ICT],
  'iam.role.view': [...READERS, ICT],
  'iam.role.assign': [HAMU],
  'iam.matrix.view': READERS,
  'iam.matrix.configure': [HAMU],
  'iam.matrix.approve': [HAMU, AMUO],
  'iam.delegation.view': [HAMU, AMUO, DACO, FACC, IA],
  'iam.delegation.create': [HAMU, AMUO, DACO, FACC, PROC, VAL],
  'iam.delegation.approve': [HAMU],
  'iam.session.view': [HAMU, ICT, IA],
  'iam.session.revoke': [HAMU, ICT],
  'iam.access_review.view': [HAMU, DACO, IA],
  'iam.access_review.confirm': [HAMU, DACO],

  // ── workflow ──
  'workflow.route.view': READERS,
  'workflow.route.configure': [HAMU],
  'workflow.queue.view': [HAMU, AMUO, DACO, DASO, VAL, MSK, DSK, CUST, PROC, FACC],
  'workflow.exception.view': [HAMU],
  'workflow.exception.resolve': [HAMU],

  // ── audit / notifications / system ──
  'audit.event.view': [HAMU, AMUO, DACO, DASO, MSK, DSK, CUST, PROC, FACC, IA, DF, CECM, GOV],
  'audit.event.view_all': [HAMU, AMUO, IA, DF, CECM, GOV],
  'audit.technical.view': [ICT],
  'notifications.template.view': [HAMU, AMUO],
  'notifications.template.configure': [HAMU],
  'system.health.view': [HAMU, IA, ICT],
  'system.config.configure': [ICT],
  'system.backup.view': [HAMU, IA, ICT],

  // ── reporting / imports ──
  'reporting.dashboard.view': ALL_BUT_ICT,
  'reporting.dataset.export': [HAMU, AMUO, DACO, DASO, VAL, MSK, DSK, CUST, PROC, FACC, IA],
  'reporting.dataset.export_pii': [HAMU, FACC, IA],
  'reporting.view.create': ALL_BUT_ICT,
  'reporting.view.publish': [HAMU, AMUO],
  'reporting.report.view': ALL_BUT_ICT,
  'reporting.report.create': [HAMU, AMUO, DACO, DASO, FACC],
  'reporting.treasury.create': [AMUO, FACC],
  'reporting.treasury.approve': [HAMU, AMUO],
  'reporting.treasury.export': [HAMU, AMUO, FACC],
  'reporting.certify.approve': [DACO],
  'reporting.certify.create': [AMUO, DASO],
  'imports.batch.view': [HAMU, AMUO, MSK, DSK, FACC, DASO, DACO],
  'imports.batch.create': [HAMU, AMUO, MSK, DSK, FACC, DASO],
  'imports.batch.validate_post': [HAMU, AMUO],

  // ── assets (Dev B) ──
  'assets.asset.view': [HAMU, AMUO, DACO, DASO, VAL, DSK, CUST, PROC, FACC, IA, DF, CECM, GOV],
  'assets.registration.create': [HAMU, AMUO, DASO, PROC],
  'assets.registration.approve': [DACO],
  'assets.registration.validate_post': [HAMU, AMUO],
  'assets.movement.create': [HAMU, AMUO, DASO],
  'assets.movement.approve': [DACO],
  'assets.transfer.create': [HAMU, AMUO, DASO],
  'assets.transfer.approve': [DACO],
  'assets.transfer.validate_post': [HAMU, AMUO],
  'assets.custody.create': [HAMU, AMUO, DACO, DASO, DSK],
  'assets.custody.acknowledge': [CUST, DASO, DACO],
  'assets.signout.create': [HAMU, AMUO, DACO, DASO, DSK],
  'assets.verification.create': [HAMU, AMUO, DASO, DSK],
  'assets.verification.report_fault': [HAMU, AMUO, DACO, DASO, DSK, CUST],
  'assets.tag.create': [HAMU, AMUO],
  'assets.tag.request_reprint': [HAMU, AMUO, DASO],
  'assets.disposal.create': [HAMU, AMUO, DASO],
  'assets.disposal.endorse': [DACO],
  'assets.disposal.validate_post': [HAMU, AMUO],
  // Statutory approvals: separate keys, assigned to named users, never to HAMU by default.
  'assets.disposal.statutory_approve': [PROC],
  'assets.disposal.accounting_officer_approve': [],
  'assets.loss.create': [HAMU, AMUO, DACO, DASO, MSK, DSK, CUST],
  'assets.loss.approve': [FACC],
  'assets.loss.delegated_approve': [],
  'valuation.rate.create': [VAL],
  'valuation.rate.approve': [HAMU],
  'valuation.revaluation.create': [VAL, AMUO],
  'valuation.revaluation.validate_post': [HAMU],
  'valuation.depreciation.validate_post': [HAMU],
  'valuation.depreciation.review': [AMUO],

  // ── projects / registers (Dev C) ──
  'projects.wip.create': [HAMU, AMUO, DASO, PROC],
  'projects.capitalisation.approve': [FACC],
  'projects.capitalisation.validate_post': [HAMU],
  'registers.financial.create': [HAMU, AMUO, FACC],
  'registers.financial.approve': [FACC],
  'registers.legal.create': [HAMU, AMUO, FACC],

  // ── inventory (Dev C) ──
  'inventory.grn.validate_post': [HAMU, AMUO, MSK],
  'inventory.dept_grn.validate_post': [HAMU, AMUO, MSK, DSK],
  'inventory.requisition.create': [HAMU, AMUO, MSK, DSK],
  'inventory.requisition.approve': [HAMU, AMUO, MSK],
  'inventory.issue.validate_post': [HAMU, AMUO, MSK, DSK],
  'inventory.receipt.approve': [HAMU, AMUO, DACO, DASO, MSK, DSK, CUST],
  'inventory.adjustment.create': [HAMU, AMUO, MSK, DSK],
  'inventory.adjustment.approve': [HAMU, AMUO, DACO],
  'inventory.stocktake.create': [HAMU, AMUO, MSK, DSK],
  'inventory.stocktake.approve': [HAMU, AMUO, DACO],
  'inventory.writeoff.create': [HAMU, AMUO, FACC],
};

export const PERMISSION_KEYS = Object.keys(GRANTS);

/** Keys HAMU can never grant to themself (guide §4 super-admin safeguards). */
export const SELF_GRANT_FORBIDDEN = new Set([
  'assets.disposal.statutory_approve',
  'assets.disposal.accounting_officer_approve',
  'assets.loss.delegated_approve',
]);

export function defaultMatrix(): Record<RoleCode, string[]> {
  const out = Object.fromEntries(ROLE_CODES.map((r) => [r, [] as string[]])) as Record<RoleCode, string[]>;
  for (const [key, roles] of Object.entries(GRANTS)) for (const r of roles) out[r].push(key);
  return out;
}

export function describePermission(key: string): { module: string; object: string; action: string } {
  const [module = '', object = '', action = ''] = key.split('.');
  return { module, object, action };
}
