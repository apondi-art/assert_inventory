import { scopeFor } from '../iam/permissions.js';
import { registerDataset } from './datasets.js';

/** Datasets owned by the platform. Dev B / Dev C register theirs the same way. */
export function registerPlatformDatasets(): void {
  registerDataset({
    key: 'users', label: 'Users', module: 'iam', description: 'System users, roles and access state',
    from: `iam.users u LEFT JOIN core.org_unit hu ON hu.id = u.home_unit_id`,
    viewPermission: 'iam.user.view', pk: 'u.id', link: '/admin/users/{id}',
    searchColumns: ['full_name', 'email', 'personal_no'],
    columns: [
      { key: 'full_name', label: 'Name', type: 'text', sql: 'u.full_name', width: 28 },
      { key: 'email', label: 'Email', type: 'text', sql: 'u.email::text', width: 30 },
      { key: 'job_title', label: 'Job title', type: 'text', sql: 'u.job_title', width: 24 },
      { key: 'personal_no', label: 'Personal no.', type: 'text', sql: 'u.personal_no', mask: 'pii', width: 14 },
      { key: 'phone', label: 'Phone', type: 'text', sql: 'u.phone', mask: 'pii', width: 16 },
      { key: 'status', label: 'Status', type: 'enum', sql: 'u.status', enumValues: ['pending', 'active', 'locked', 'deactivated'], width: 12 },
      { key: 'department', label: 'Home unit', type: 'text', sql: 'hu.name', width: 28 },
      { key: 'roles', label: 'Roles', type: 'text', filter: 'text', sql: `(SELECT string_agg(ro.name, ', ' ORDER BY ro.name) FROM iam.user_roles r JOIN iam.roles ro ON ro.code = r.role_code WHERE r.user_id = u.id AND r.revoked_at IS NULL)`, sortable: false, width: 20 },
      { key: 'mfa_enabled', label: 'MFA', type: 'boolean', sql: 'u.mfa_enabled', width: 8 },
      { key: 'last_login_at', label: 'Last sign-in', type: 'datetime', sql: 'u.last_login_at', width: 18 },
      { key: 'created_at', label: 'Created', type: 'datetime', sql: 'u.created_at', width: 18 },
    ],
    defaultColumns: ['full_name', 'email', 'roles', 'department', 'status', 'mfa_enabled', 'last_login_at'],
    defaultSort: [{ field: 'full_name', dir: 'asc' }],
    dateFields: ['last_login_at', 'created_at'],
    scope: (qb, ctx) => {
      const s = scopeFor(ctx.user, 'iam.user.view');
      if (s.countyWide) return;
      qb.where((w) => {
        w.where('u.id', ctx.user.id);
        if (s.departmentIds.length) {
          w.orWhereIn('u.home_unit_id', s.departmentIds).orWhereRaw(
            `EXISTS (SELECT 1 FROM iam.user_roles r WHERE r.user_id = u.id AND r.revoked_at IS NULL AND r.scope_ids && ?::uuid[])`, [s.departmentIds]);
        }
      });
    },
  });

  registerDataset({
    key: 'audit', label: 'Audit trail', module: 'audit', description: 'Append-only record of who did what, when and from where',
    from: `audit.audit_event e LEFT JOIN iam.users au ON au.id = e.user_id LEFT JOIN core.org_unit ad ON ad.id = e.department_id`,
    viewPermission: 'audit.event.view', pk: 'e.id',
    searchColumns: ['document_no', 'reason', 'object_type'],
    columns: [
      { key: 'occurred_at', label: 'When', type: 'datetime', sql: 'e.occurred_at', width: 18 },
      { key: 'user', label: 'User', type: 'text', sql: 'au.full_name', width: 24 },
      { key: 'role', label: 'Role', type: 'text', sql: '(SELECT name FROM iam.roles WHERE code = e.role_used)', width: 24 },
      { key: 'action', label: 'Action', type: 'enum', sql: 'e.action', width: 14 },
      { key: 'object_type', label: 'Record type', type: 'text', sql: 'e.object_type', width: 18 },
      { key: 'object_id', label: 'Record', type: 'text', sql: 'e.object_id', width: 20 },
      { key: 'document_no', label: 'Reference no.', type: 'text', sql: 'e.document_no', width: 22 },
      { key: 'department', label: 'Department', type: 'text', sql: 'ad.name', width: 24 },
      { key: 'reason', label: 'Reason / comment', type: 'text', sql: 'e.reason', width: 30 },
      { key: 'ip', label: 'IP', type: 'text', sql: 'e.ip', permission: 'audit.event.view_all', width: 14 },
    ],
    defaultColumns: ['occurred_at', 'user', 'action', 'object_type', 'document_no', 'reason'],
    defaultSort: [{ field: 'occurred_at', dir: 'desc' }],
    dateFields: ['occurred_at'],
    scope: (qb, ctx) => {
      if (scopeFor(ctx.user, 'audit.event.view_all').countyWide) return;
      const s = scopeFor(ctx.user, 'audit.event.view');
      qb.where((w) => {
        w.where('e.user_id', ctx.user.id);
        if (s.departmentIds.length) w.orWhereIn('e.department_id', s.departmentIds);
      });
    },
  });

  registerDataset({
    key: 'approvals', label: 'Approvals', module: 'workflow', description: 'Asset transactions in or through the approval workflow',
    from: `workflow.instance i JOIN iam.users iu ON iu.id = i.initiator_id LEFT JOIN core.org_unit d ON d.id = i.department_id`,
    viewPermission: 'workflow.queue.view', pk: 'i.id', link: '/approvals/{id}',
    searchColumns: ['document_no', 'title'],
    columns: [
      { key: 'document_no', label: 'Reference no.', type: 'text', sql: 'i.document_no', width: 24 },
      { key: 'document_type', label: 'Asset transaction', type: 'text', sql: 'i.document_type', width: 8 },
      { key: 'title', label: 'Title', type: 'text', sql: 'i.title', width: 30 },
      { key: 'state', label: 'State', type: 'enum', sql: 'i.state', enumValues: ['in_approval', 'approved', 'posted', 'returned', 'rejected', 'cancelled', 'reversed', 'exception'], width: 12 },
      { key: 'initiator', label: 'Initiated by', type: 'text', sql: 'iu.full_name', width: 22 },
      { key: 'department', label: 'Department', type: 'text', sql: 'd.name', width: 26 },
      { key: 'amount', label: 'Amount (KES)', type: 'money', sql: 'i.amount', width: 16 },
      { key: 'started_at', label: 'Submitted', type: 'datetime', sql: 'i.started_at', width: 18 },
      { key: 'finished_at', label: 'Finished', type: 'datetime', sql: 'i.finished_at', width: 18 },
      { key: 'hours_open', label: 'Hours open', type: 'number', sql: `round(extract(epoch FROM (coalesce(i.finished_at, now()) - i.started_at)) / 3600)`, width: 10 },
    ],
    defaultColumns: ['document_no', 'document_type', 'title', 'state', 'initiator', 'amount', 'started_at'],
    defaultSort: [{ field: 'started_at', dir: 'desc' }],
    dateFields: ['started_at', 'finished_at'],
    scope: (qb, ctx) => {
      const s = scopeFor(ctx.user, 'audit.event.view_all');
      if (s.countyWide) return;
      const dept = scopeFor(ctx.user, 'workflow.queue.view');
      qb.where((w) => {
        w.where('i.initiator_id', ctx.user.id).orWhereRaw(
          `EXISTS (SELECT 1 FROM workflow.action a WHERE a.instance_id = i.id AND a.user_id = ?)`, [ctx.user.id]);
        if (dept.departmentIds.length) w.orWhereIn('i.department_id', dept.departmentIds);
      });
    },
  });
}
