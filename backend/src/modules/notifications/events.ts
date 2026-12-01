/** Notification event catalogue (guide §15). Seeded into notifications.template; HAMU can edit wording. */
export interface EventDef {
  type: string;
  description: string;
  title: string;
  body: string;
  mandatory: boolean;
  email: boolean;
}

export const EVENTS: EventDef[] = [
  { type: 'approval_waiting', description: 'A request is waiting for your approval', title: '{{docType}} {{docNo}} needs your approval', body: '{{initiator}} submitted {{docType}} {{docNo}} ({{title}}). Step: {{step}}. Due {{due}}.', mandatory: true, email: true },
  { type: 'approval_reminder', description: 'SLA reminder for a pending approval', title: 'Reminder: {{docNo}} is {{percent}}% through its SLA', body: '{{docType}} {{docNo}} has been waiting since {{since}}.', mandatory: true, email: true },
  { type: 'approval_escalated', description: 'Approval escalated after SLA breach', title: 'Escalation: {{docNo}} breached its SLA', body: '{{docType}} {{docNo}} has waited twice its SLA at step {{step}}.', mandatory: true, email: true },
  { type: 'approval_returned', description: 'Your request was returned', title: '{{docNo}} was returned to you', body: '{{actor}} returned {{docType}} {{docNo}}: {{comment}}', mandatory: true, email: true },
  { type: 'approval_rejected', description: 'Your request was rejected', title: '{{docNo}} was rejected', body: '{{actor}} rejected {{docType}} {{docNo}}: {{comment}}', mandatory: true, email: true },
  { type: 'approval_posted', description: 'Your asset transaction was posted', title: '{{docNo}} has been posted', body: '{{docType}} {{docNo}} completed approval and was posted.', mandatory: false, email: false },
  { type: 'workflow_exception', description: 'No eligible approver for a request', title: 'No eligible approver for {{docNo}}', body: '{{docType}} {{docNo}} has no eligible approver at step {{step}} and needs the exception queue.', mandatory: true, email: true },
  { type: 'asset_assigned', description: 'An asset was assigned to you', title: 'Asset {{assetCode}} assigned to you', body: 'Please acknowledge custody of {{assetCode}} — {{description}}.', mandatory: true, email: true },
  { type: 'signout_due', description: 'Equipment return due or overdue', title: 'Return due: {{assetCode}}', body: '{{assetCode}} is due back on {{due}}.', mandatory: true, email: true },
  { type: 'imprest_due', description: 'Imprest surrender due or overdue', title: 'Imprest surrender due {{due}}', body: 'Warrant {{warrant}} must be surrendered by {{due}}.', mandatory: true, email: true },
  { type: 'stock_alert', description: 'Below reorder level or expiring stock', title: 'Stock alert: {{count}} item(s)', body: '{{summary}}', mandatory: false, email: true },
  { type: 'verification_due', description: 'Physical verification due', title: 'Verification due for {{unit}}', body: '{{count}} assets are due for verification.', mandatory: false, email: true },
  { type: 'expiry_alert', description: 'Insurance, warranty, lease, licence or guarantee expiring', title: '{{what}} expires in {{days}} days', body: '{{what}} ({{ref}}) expires on {{date}}.', mandatory: true, email: true },
  { type: 'revaluation_due', description: 'Revaluation due', title: 'Revaluation due for {{class}}', body: 'Next revaluation is due on {{date}}.', mandatory: true, email: true },
  { type: 'treasury_report_due', description: 'Quarterly Treasury report deadline', title: 'Treasury report due {{date}}', body: 'The quarterly report is due on {{date}}.', mandatory: true, email: true },
  { type: 'disposal_plan_due', description: 'Annual disposal plan deadline', title: 'Disposal plan due 15 October', body: 'Submit the annual disposal plan by {{date}}.', mandatory: true, email: true },
  { type: 'security_alert', description: 'Security alert', title: 'Security alert: {{what}}', body: '{{detail}}', mandatory: true, email: true },
  { type: 'export_ready', description: 'Your export is ready', title: 'Export ready: {{dataset}}', body: 'Your {{format}} export of {{dataset}} ({{rows}} rows) is ready. Link expires {{expires}}.', mandatory: false, email: true },
  { type: 'export_failed', description: 'Your download could not be prepared', title: 'Download failed: {{dataset}}', body: 'The {{format}} file of {{dataset}} could not be prepared. Request it again from the report.', mandatory: false, email: true },
  { type: 'import_finished', description: 'Your import finished', title: 'Import {{batchNo}} {{status}}', body: '{{summary}}', mandatory: false, email: true },
  { type: 'matrix_change_pending', description: 'A permission matrix change needs a second reviewer', title: 'Permission change awaiting review', body: '{{actor}} proposed a change to the permission matrix.', mandatory: true, email: true },
  { type: 'delegation_pending', description: 'A delegation needs approval', title: 'Delegation request from {{actor}}', body: '{{actor}} asks to delegate {{role}} to {{delegate}} from {{from}} to {{to}}.', mandatory: true, email: true },
  { type: 'delegation_decided', description: 'Your delegation was decided', title: 'Delegation {{decision}}', body: 'Your delegation to {{delegate}} was {{decision}}.', mandatory: true, email: false },
  { type: 'account_request_pending', description: 'An account request needs approval', title: 'Account request: {{name}}', body: '{{actor}} requested an account for {{name}} ({{email}}).', mandatory: true, email: true },
  { type: 'access_review_due', description: 'Quarterly access review', title: 'Access review for {{quarter}}', body: 'Please confirm the access of your users for {{quarter}}.', mandatory: true, email: true },
];

export const SYSTEM_EMAILS = {
  invite: { subject: 'Your Kisumu County IAMRS account', cta: 'Set your password' },
  reset: { subject: 'Reset your IAMRS password', cta: 'Choose a new password' },
  newDevice: { subject: 'New sign-in to your IAMRS account', cta: 'Review sign-in activity' },
} as const;
