import db from '../config/db.config.js';
import { NotificationModel } from '../models/Notification.js';
import { sendMail, emailHtml } from '../utils/mailer.js';
import { frontendUrl } from '../config/mail.config.js';
import { AssetTransaction } from '../models/Asset.js';

interface UserBasic {
  id: string;
  email: string;
  full_name: string;
}

// ─── Internal helpers ──────────────────────────────────────────────────────

async function getUserById(userId: string): Promise<UserBasic | null> {
  return db('users').where({ id: userId }).first('id', 'email', 'full_name') ?? null;
}

async function getDeptHead(departmentId: string): Promise<UserBasic | null> {
  // Skip query if departmentId is empty or not a valid UUID
  if (!departmentId || departmentId === '' || !isValidUUID(departmentId)) {
    return null;
  }
  
  return db('staff')
    .join('users', 'users.id', 'staff.user_id')
    .where({ 'staff.department_id': departmentId, 'staff.is_head': true })
    .first('users.id', 'users.email', 'users.full_name') ?? null;
}

function isValidUUID(str: string): boolean {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(str);
}

async function getAllAdmins(): Promise<UserBasic[]> {
  return db('users').where({ role: 'admin', is_active: true }).select('id', 'email', 'full_name');
}

async function getAllAssetOfficers(): Promise<UserBasic[]> {
  return db('staff')
    .join('users', 'users.id', 'staff.user_id')
    .whereRaw("staff.roles::text LIKE '%ASSET_OFFICER%'")
    .where('users.is_active', true)
    .select('users.id', 'users.email', 'users.full_name');
}

async function getComplaintsManagers(departmentId: string): Promise<UserBasic[]> {
  return db('staff')
    .join('users', 'users.id', 'staff.user_id')
    .where('staff.department_id', departmentId)
    .whereRaw("staff.roles::text LIKE '%COMPLAINTS_MANAGER%'")
    .select('users.id', 'users.email', 'users.full_name');
}

async function getStaffUser(staffId: string): Promise<UserBasic | null> {
  return db('staff')
    .join('users', 'users.id', 'staff.user_id')
    .where('staff.id', staffId)
    .first('users.id', 'users.email', 'users.full_name') ?? null;
}

// ─── Notification builders ─────────────────────────────────────────────────

async function notifyUser(user: UserBasic, type: string, title: string, message: string, link?: string | null): Promise<void> {
  try {
    await NotificationModel.create({ user_id: user.id, type, title, message, link });
  } catch (err) {
    console.error(`[Notification DB error] user=${user.id} type=${type}`, err);
  }
  try {
    // Convert relative link to absolute URL for emails
    const absoluteLink = link ? `${frontendUrl.replace(/\/$/, '')}${link}` : undefined;
    await sendMail({ to: user.email, subject: title, html: emailHtml(title, message, absoluteLink) });
  } catch (err) {
    console.error(`[Notification email error] user=${user.id} type=${type}`, err);
  }
}

async function notifyMany(users: UserBasic[], type: string, title: string, message: string, link?: string | null): Promise<void> {
  await Promise.allSettled(users.map(u => notifyUser(u, type, title, message, link)));
}

// Build unique recipient list from multiple sources
function buildRecipients(...sources: (UserBasic | UserBasic[] | null | undefined)[]): UserBasic[] {
  const map = new Map<string, UserBasic>();
  for (const source of sources) {
    if (!source) continue;
    const users = Array.isArray(source) ? source : [source];
    for (const user of users) {
      if (user?.id) map.set(user.id, user);
    }
  }
  return [...map.values()];
}

// ─── Generic notification helper ───────────────────────────────────────────

interface NotificationConfig {
  type: string;
  title: string;
  message: string;
  link: string;
  recipients: UserBasic[];
  excludeUserId?: string;
}

async function sendNotification(config: NotificationConfig): Promise<void> {
  const recipients = config.excludeUserId 
    ? config.recipients.filter(r => r.id !== config.excludeUserId)
    : config.recipients;
  
  if (recipients.length === 0) return;
  
  await notifyMany(recipients, config.type, config.title, config.message, config.link);
}

// ─── Public trigger functions ──────────────────────────────────────────────

export const NotificationService = {

  // ─── Requisition Notifications ─────────────────────────────────────────────

  async onRequisitionSubmitted(requisition: { requisition_number: string; department_id: string; requested_by: string; item_description: string }): Promise<void> {
    const [deptHead, admins] = await Promise.all([getDeptHead(requisition.department_id), getAllAdmins()]);
    await sendNotification({
      type: 'requisition_submitted',
      title: 'New Requisition Submitted',
      message: `Requisition ${requisition.requisition_number} — "${requisition.item_description}" has been submitted and requires review.`,
      link: '/dashboard/admin/requisitions',
      recipients: buildRecipients(deptHead, admins),
      excludeUserId: requisition.requested_by,
    });
  },

  async onRequisitionAssignedToReview(requisition: { requisition_number: string; item_description: string; department_id: string }, assignedOfficerId: string): Promise<void> {
    const officer = await getUserById(assignedOfficerId);
    if (officer) {
      await notifyUser(officer, 'requisition_assigned', 'Requisition Assigned for Review',
        `You have been assigned to review requisition ${requisition.requisition_number} — "${requisition.item_description}". Please review and provide your assessment.`,
        '/dashboard/user/requisitions');
    }
  },

  async onRequisitionReviewed(requisition: { requisition_number: string; requested_by: string; item_description: string }): Promise<void> {
    const submitter = await getUserById(requisition.requested_by);
    if (submitter) {
      await notifyUser(submitter, 'requisition_reviewed', 'Requisition Reviewed',
        `Your requisition ${requisition.requisition_number} — "${requisition.item_description}" has been reviewed and is awaiting approval.`,
        '/dashboard/user/requisitions');
    }
  },

  async onRequisitionApproved(requisition: { requisition_number: string; requested_by: string; department_id: string; item_description: string }): Promise<void> {
    const [submitter, deptHead] = await Promise.all([getUserById(requisition.requested_by), getDeptHead(requisition.department_id)]);
    const title = 'Requisition Approved';
    const message = `Requisition ${requisition.requisition_number} — "${requisition.item_description}" has been approved.`;
    if (submitter) await notifyUser(submitter, 'requisition_approved', title, message, '/dashboard/user/requisitions');
    if (deptHead && deptHead.id !== requisition.requested_by) await notifyUser(deptHead, 'requisition_approved', title, message, '/dashboard/user/requisitions');
  },

  async onRequisitionRejected(requisition: { requisition_number: string; requested_by: string; item_description: string; rejection_reason?: string | null }): Promise<void> {
    const submitter = await getUserById(requisition.requested_by);
    if (submitter) {
      const reasonStr = requisition.rejection_reason ? ` Reason: ${requisition.rejection_reason}` : '';
      await notifyUser(submitter, 'requisition_rejected', 'Requisition Rejected',
        `Your requisition ${requisition.requisition_number} — "${requisition.item_description}" has been rejected.${reasonStr}`,
        '/dashboard/user/requisitions');
    }
  },

  async onFinanceAction(requisition: { requisition_number: string; requested_by: string; department_id: string; item_description: string; finance_action?: string | null; finance_reason?: string | null }): Promise<void> {
    const [submitter, deptHead, admins] = await Promise.all([
      getUserById(requisition.requested_by), getDeptHead(requisition.department_id), getAllAdmins()
    ]);
    
    const actionLabel = requisition.finance_action === 'submit_for_approval' ? 'submitted for approval by Finance' : 
                       requisition.finance_action === 'reject' ? 'rejected by Finance' : 'marked complete by Finance';
    const title = `Requisition ${actionLabel.charAt(0).toUpperCase() + actionLabel.slice(1)}`;
    const noteStr = requisition.finance_reason ? ` Note: ${requisition.finance_reason}` : '';
    const message = `Requisition ${requisition.requisition_number} — "${requisition.item_description}" has been ${actionLabel}.${noteStr}`;

    await Promise.allSettled([
      submitter && notifyUser(submitter, 'finance_action', title, message, '/dashboard/user/requisitions'),
      deptHead && notifyUser(deptHead, 'finance_action', title, message, '/dashboard/user/requisitions'),
      ...admins.map(a => notifyUser(a, 'finance_action', title, message, '/dashboard/admin/requisitions')),
    ]);
  },

  // ─── Payment Notifications ────────────────────────────────────────────────

  async onPaymentRecorded(payment: { payment_number: string; amount: number; authorized_by?: string | null; project_id: string }): Promise<void> {
    if (!payment.authorized_by) return;
    const [authorizer, project] = await Promise.all([getUserById(payment.authorized_by), db('projects').where({ id: payment.project_id }).first('title')]);
    if (authorizer) {
      await notifyUser(authorizer, 'payment_recorded', 'Payment Authorization Required',
        `Payment ${payment.payment_number} of Ksh ${Number(payment.amount).toLocaleString()} for project "${project?.title ?? 'Unknown'}" has been recorded and requires your authorization.`,
        '/dashboard/admin/projects');
    }
  },

  async onPaymentPaid(payment: { payment_number: string; amount: number; project_id: string }): Promise<void> {
    const [project, admins] = await Promise.all([db('projects').where({ id: payment.project_id }).first('title', 'department_id'), getAllAdmins()]);
    const deptHead = project?.department_id ? await getDeptHead(project.department_id) : null;
    await sendNotification({
      type: 'payment_paid',
      title: 'Payment Disbursed',
      message: `Payment ${payment.payment_number} of Ksh ${Number(payment.amount).toLocaleString()} for project "${project?.title ?? 'Unknown'}" has been marked as paid.`,
      link: '/dashboard/admin/projects',
      recipients: buildRecipients(admins, deptHead),
    });
  },

  async onPaymentCancelled(payment: { payment_number: string; amount: number; project_id: string }): Promise<void> {
    const [project, admins] = await Promise.all([db('projects').where({ id: payment.project_id }).first('title'), getAllAdmins()]);
    await sendNotification({
      type: 'payment_cancelled',
      title: 'Payment Cancelled',
      message: `Payment ${payment.payment_number} of Ksh ${Number(payment.amount).toLocaleString()} for project "${project?.title ?? 'Unknown'}" has been cancelled.`,
      link: '/dashboard/admin/projects',
      recipients: admins,
    });
  },

  // ─── Milestone Notifications ─────────────────────────────────────────────

  async onMilestoneAssigned(milestone: { title: string; assigned_to: string | null; project_id: string }): Promise<void> {
    if (!milestone.assigned_to) return;
    const [assignee, project] = await Promise.all([getUserById(milestone.assigned_to), db('projects').where({ id: milestone.project_id }).first('title')]);
    if (assignee) {
      await notifyUser(assignee, 'milestone_assigned', 'Milestone Assigned to You',
        `You have been assigned to milestone "${milestone.title}" in project "${project?.title ?? 'Unknown'}".`,
        '/dashboard/user/projects');
    }
  },

  async onMilestoneCompleted(milestone: { title: string; project_id: string }): Promise<void> {
    const [project, admins] = await Promise.all([db('projects').where({ id: milestone.project_id }).first('title', 'department_id'), getAllAdmins()]);
    const deptHead = project?.department_id ? await getDeptHead(project.department_id) : null;
    await sendNotification({
      type: 'milestone_completed',
      title: 'Milestone Completed',
      message: `Milestone "${milestone.title}" in project "${project?.title ?? 'Unknown'}" has been completed.`,
      link: '/dashboard/admin/projects',
      recipients: buildRecipients(admins, deptHead),
    });
  },

  // ─── Project Notifications ─────────────────────────────────────────────────

  async onProjectStatusChanged(project: { id: string; project_number: string; title: string; department_id: string; status: string; project_manager_id?: string | null }): Promise<void> {
    const [admins, deptHead, pm] = await Promise.all([
      getAllAdmins(),
      getDeptHead(project.department_id),
      project.project_manager_id ? getUserById(project.project_manager_id) : null,
    ]);
    const statusLabels: Record<string, string> = { delayed: 'Delayed', completed: 'Completed', cancelled: 'Cancelled', terminated: 'Terminated', in_progress: 'In Progress' };
    const label = statusLabels[project.status] ?? project.status;
    const message = `Project ${project.project_number} — "${project.title}" has been marked as ${label.toLowerCase()}.`;
    const type = `project_${project.status}`;
    const title = `Project ${label}`;
    await sendNotification({
      type,
      title,
      message,
      link: '/dashboard/admin/projects',
      recipients: buildRecipients(admins, deptHead),
    });
    if (pm) {
      await notifyUser(pm, type, title, message, '/dashboard/user/projects');
    }
  },

  async onProjectCreated(project: { id: string; project_number: string; title: string; department_id: string; project_manager_id?: string | null }, requisition?: { requested_by: string } | null): Promise<void> {
    const [deptHead, admins, projectManager, submitter] = await Promise.all([
      getDeptHead(project.department_id), getAllAdmins(),
      project.project_manager_id ? getUserById(project.project_manager_id) : null,
      requisition?.requested_by ? getUserById(requisition.requested_by) : null,
    ]);
    await sendNotification({
      type: 'project_created',
      title: 'New Project Created',
      message: `Project ${project.project_number} — "${project.title}" has been created and assigned.`,
      link: '/dashboard/admin/projects',
      recipients: buildRecipients(deptHead, admins, projectManager, submitter),
    });
  },

  // ─── Project Completion Notifications ──────────────────────────────────────

  async onProjectCompletionRequested(project: { id: string; project_number: string; title: string; department_id: string; project_manager_id?: string | null; completion_notes?: string | null }): Promise<void> {
    const [deptHead, admins, projectManager] = await Promise.all([
      getDeptHead(project.department_id),
      getAllAdmins(),
      project.project_manager_id ? getUserById(project.project_manager_id) : null,
    ]);

    const notesText = project.completion_notes ? ` Notes: "${project.completion_notes}"` : '';

    await sendNotification({
      type: 'project_completion_requested',
      title: 'Project Completion Requested',
      message: `Project ${project.project_number} — "${project.title}" has a completion request pending your approval.${notesText}`,
      link: '/dashboard/admin/projects',
      recipients: buildRecipients(deptHead, admins),
    });

    for (const admin of admins) {
      const emailContent = emailHtml(
        `Project Completion Request: ${project.project_number}`,
        `Hello ${admin.full_name},<br><br>A project completion request is awaiting your approval.<br><br><strong>Project:</strong> ${project.project_number} — "${project.title}"<br><strong>Project Manager:</strong> ${projectManager?.full_name || 'Unknown'}${project.completion_notes ? `<br><strong>Notes:</strong> ${project.completion_notes}` : ''}<br><br>Please review and approve or reject this request.`,
        `${frontendUrl}/dashboard/admin/projects`
      );
      await sendMail({
        to: admin.email,
        subject: `Project Completion Request: ${project.project_number}`,
        html: emailContent,
      }).catch(console.error);
    }
  },

  async onProjectCompletionApproved(project: { id: string; project_number: string; title: string; project_manager_id?: string | null }): Promise<void> {
    if (!project.project_manager_id) return;
    const projectManager = await getUserById(project.project_manager_id);
    if (!projectManager) return;
    await notifyUser(projectManager, 'project_completion_approved', 'Project Completion Approved',
      `Your completion request for project ${project.project_number} — "${project.title}" has been approved. The project is now marked as completed.`,
      '/dashboard/user/projects');
  },

  async onProjectCompletionRejected(project: { id: string; project_number: string; title: string; project_manager_id?: string | null }, rejectionReason: string): Promise<void> {
    if (!project.project_manager_id) return;
    const projectManager = await getUserById(project.project_manager_id);
    if (!projectManager) return;
    await notifyUser(projectManager, 'project_completion_rejected', 'Project Completion Rejected',
      `Your completion request for project ${project.project_number} — "${project.title}" was rejected. Reason: "${rejectionReason}". Please address the issues and submit again.`,
      '/dashboard/user/projects');
  },

  // ─── Staff Notifications ───────────────────────────────────────────────────

  async onStaffRolesUpdated(staffId: string, newRoles: string[]): Promise<void> {
    const row = await db('staff').join('users', 'users.id', 'staff.user_id').where('staff.id', staffId).first('users.id', 'users.email', 'users.full_name');
    if (row) {
      await notifyUser(row, 'staff_roles_updated', 'Your Roles Have Been Updated',
        `Your system roles have been updated. Current roles: ${newRoles.join(', ')}.`, '/dashboard/user');
    }
  },

  async onStaffRemoved(userId: string): Promise<void> {
    const user = await getUserById(userId);
    if (user) {
      await notifyUser(user, 'staff_removed', 'Department Access Removed',
        'Your staff membership has been removed. Contact an administrator if you believe this is an error.', null);
    }
  },

  // ─── Department Transfer Notifications ────────────────────────────────────

  async onStaffTransferred(user: { id: string; full_name: string; email: string }, fromDeptId: string | null, toDeptId: string, newRoles: string[]): Promise<void> {
    // Get department names
    const [fromDept, toDept] = await Promise.all([
      fromDeptId ? db('departments').where({ id: fromDeptId }).first('name') : null,
      db('departments').where({ id: toDeptId }).first('name'),
    ]);

    const fromDeptName = fromDept?.name || 'No Department';
    const toDeptName = toDept?.name || 'Unknown Department';

    // Notify the transferred user
    await notifyUser(user, 'staff_transferred', 'Department Transfer Completed',
      `You have been transferred from "${fromDeptName}" to "${toDeptName}". Your new roles: ${newRoles.join(', ')}.`, '/dashboard/user');

    // Notify department heads
    const [fromHead, toHead] = await Promise.all([
      fromDeptId ? getDeptHead(fromDeptId) : null,
      getDeptHead(toDeptId),
    ]);

    // Notify old department head
    if (fromHead && fromHead.id !== user.id) {
      await notifyUser(fromHead, 'staff_transferred', 'Staff Member Transferred Out',
        `${user.full_name} has been transferred out of your department to "${toDeptName}".`, '/dashboard/admin/staff');
    }

    // Notify new department head
    if (toHead && toHead.id !== user.id) {
      await notifyUser(toHead, 'staff_transferred', 'New Staff Member Transferred In',
        `${user.full_name} has been transferred to your department from "${fromDeptName}". New roles: ${newRoles.join(', ')}.`, '/dashboard/admin/staff');
    }
  },

  // ─── Complaint Notifications ─────────────────────────────────────────────

  async onComplaintAssigned(complaint: { complaint_number: string; description: string; department_id: string; assigned_to_officer_id?: string; assigned_to_officer_name?: string }): Promise<void> {
    console.log(`[Notification] Processing complaint assignment: ${complaint.complaint_number}`);
    const [deptHead, managers, admins] = await Promise.all([
      getDeptHead(complaint.department_id), getComplaintsManagers(complaint.department_id), getAllAdmins()
    ]);
    
    const officer = complaint.assigned_to_officer_id ? await getStaffUser(complaint.assigned_to_officer_id) : null;
    const recipients = buildRecipients(deptHead, managers, admins, officer);
    
    const officerName = officer?.full_name;
    const title = 'New Complaint Assigned';
    const message = officerName
      ? `Complaint ${complaint.complaint_number} — "${complaint.description.substring(0, 100)}..." has been assigned to ${officerName}. Please review and start work.`
      : `Complaint ${complaint.complaint_number} — "${complaint.description.substring(0, 100)}..." has been assigned to your department and is awaiting officer assignment.`;
    const link = officer ? '/dashboard/user/complaints' : '/dashboard/admin/complaints';
    
    console.log(`[Notification] Sending ${recipients.length} notifications for complaint assignment`);
    await sendNotification({ type: 'complaint_assigned', title, message, link, recipients });
    console.log(`[Notification] Completed complaint assignment notifications for ${complaint.complaint_number}`);
  },

  async onComplaintSubmitted(complaint: { id: number; complaint_number: string; description: string; department_id: string }): Promise<void> {
    const [deptHead, managers, admins] = await Promise.all([
      getDeptHead(complaint.department_id), getComplaintsManagers(complaint.department_id), getAllAdmins()
    ]);
    await sendNotification({
      type: 'complaint_submitted',
      title: 'New Complaint Submitted',
      message: `Complaint ${complaint.complaint_number} — "${complaint.description.substring(0, 100)}..." has been submitted and requires assignment.`,
      link: '/dashboard/admin/complaints',
      recipients: buildRecipients(deptHead, managers, admins),
    });
  },

  async onComplaintWorkStarted(complaint: { id: number; complaint_number: string; description: string; department_id: string; assigned_to_officer_id?: string; created_by_receiver_id?: string }): Promise<void> {
    const [deptHead, managers, assignedOfficer, receiver] = await Promise.all([
      getDeptHead(complaint.department_id), getComplaintsManagers(complaint.department_id),
      complaint.assigned_to_officer_id ? getStaffUser(complaint.assigned_to_officer_id) : null,
      complaint.created_by_receiver_id ? getStaffUser(complaint.created_by_receiver_id) : null,
    ]);
    await sendNotification({
      type: 'complaint_work_started',
      title: 'Complaint Work Started',
      message: `Work has started on Complaint ${complaint.complaint_number} — "${complaint.description.substring(0, 100)}...".`,
      link: '/dashboard/user/complaints',
      recipients: buildRecipients(deptHead, managers, assignedOfficer, receiver),
    });
  },

  async onComplaintResolved(complaint: { complaint_number: string; description: string; department_id: string; resolution: string }): Promise<void> {
    const [admins, deptHead] = await Promise.all([getAllAdmins(), getDeptHead(complaint.department_id)]);
    await sendNotification({
      type: 'complaint_resolved',
      title: 'Complaint Resolved',
      message: `Complaint ${complaint.complaint_number} has been resolved: "${complaint.resolution.substring(0, 100)}..."`,
      link: '/dashboard/admin/complaints',
      recipients: buildRecipients(admins, deptHead),
    });
  },

  async onComplaintClosed(complaint: { complaint_number: string; description: string; department_id: string }): Promise<void> {
    const [admins, deptHead] = await Promise.all([getAllAdmins(), getDeptHead(complaint.department_id)]);
    await sendNotification({
      type: 'complaint_closed',
      title: 'Complaint Closed',
      message: `Complaint ${complaint.complaint_number} — "${complaint.description.substring(0, 100)}..." has been closed.`,
      link: '/dashboard/admin/complaints',
      recipients: buildRecipients(admins, deptHead),
    });
  },

  async onComplaintNeedsReassignment(complaint: { complaint_id: number; complaint_number: string; description: string; department_id: string; affected_officer?: { id: string; email: string; full_name: string } }): Promise<void> {
    const [deptHead, managers, admins] = await Promise.all([
      getDeptHead(complaint.department_id), getComplaintsManagers(complaint.department_id), getAllAdmins()
    ]);
    const recipients = buildRecipients(deptHead, managers, admins, complaint.affected_officer);
    await sendNotification({
      type: 'complaint_needs_reassignment',
      title: 'Complaint Needs Reassignment',
      message: `Complaint ${complaint.complaint_number} — "${complaint.description.substring(0, 80)}..." requires reassignment. The previously assigned officer is no longer available.`,
      link: '/dashboard/admin/complaints?status=needs_reassignment',
      recipients,
    });
  },

  // ─── Asset Notifications ─────────────────────────────────────────────────

  async onAssetRegistered(asset: { id: string; asset_number: string; name: string; dept_id: string; created_by: string }): Promise<void> {
    const [deptHead, admins] = await Promise.all([getDeptHead(asset.dept_id), getAllAdmins()]);
    const message = `Asset ${asset.asset_number} — "${asset.name}" has been registered and requires verification.`;
    if (deptHead && deptHead.id !== asset.created_by) {
      await notifyUser(deptHead, 'asset_registered', 'New Asset Registered', message, '/dashboard/user/assets');
    }
    const adminRecipients = admins.filter(a => a.id !== asset.created_by);
    if (adminRecipients.length > 0) {
      await notifyMany(adminRecipients, 'asset_registered', 'New Asset Registered', message, '/dashboard/admin/assets');
    }
  },

  async onAssetDeptVerified(asset: { id: string; asset_number: string; name: string; dept_id: string }): Promise<void> {
    const [officers, admins] = await Promise.all([getAllAssetOfficers(), getAllAdmins()]);
    await sendNotification({
      type: 'asset_dept_verified',
      title: 'Asset Department Verified',
      message: `Asset ${asset.asset_number} — "${asset.name}" has been verified by the department head and requires final verification.`,
      link: '/dashboard/admin/assets',
      recipients: buildRecipients(officers, admins),
    });
  },

  async onAssetAdminVerified(asset: { id: string; asset_number: string; name: string; dept_id: string; created_by: string }): Promise<void> {
    const [deptHead, creator] = await Promise.all([getDeptHead(asset.dept_id), getUserById(asset.created_by)]);
    await sendNotification({
      type: 'asset_verified',
      title: 'Asset Verification Complete',
      message: `Asset ${asset.asset_number} — "${asset.name}" has been fully verified and is now active.`,
      link: '/dashboard/admin/assets',
      recipients: buildRecipients(deptHead, creator),
    });
  },

  async onAssetConditionChanged(asset: { id: string; asset_number: string; name: string; dept_id: string; condition: string }, oldCondition: string): Promise<void> {
    const [deptHead, officers] = await Promise.all([getDeptHead(asset.dept_id), getAllAssetOfficers()]);
    await sendNotification({
      type: 'asset_condition_changed',
      title: 'Asset Condition Updated',
      message: `Asset ${asset.asset_number} — "${asset.name}" condition has changed from ${oldCondition} to ${asset.condition}.`,
      link: '/dashboard/admin/assets',
      recipients: buildRecipients(deptHead, officers),
    });
  },

  async onAssetTransactionInitiated(transaction: AssetTransaction, assetName: string): Promise<void> {
    const admins = await getAllAdmins();
    await sendNotification({
      type: 'asset_transaction_initiated',
      title: 'New Asset Transaction Request',
      message: `A new ${transaction.type} request has been initiated for asset "${assetName}" and requires review.`,
      link: '/dashboard/admin/assets',
      recipients: admins,
    });
  },

  async onAssetTransactionReviewed(transaction: AssetTransaction, assetName: string): Promise<void> {
    const initiator = transaction.initiated_by ? await getUserById(transaction.initiated_by) : null;
    const title = `Asset ${transaction.type.charAt(0).toUpperCase() + transaction.type.slice(1)} Request Reviewed`;
    const message = `Your request for asset "${assetName}" has been ${transaction.status}.`;
    
    if (initiator) await notifyUser(initiator, 'asset_transaction_reviewed', title, message, '/dashboard/user/assets');
    
    if (transaction.status === 'awaiting_acceptance' && transaction.type === 'transfer' && transaction.to_dept_id) {
      const receivingHead = await getDeptHead(transaction.to_dept_id);
      if (receivingHead) {
        await notifyUser(receivingHead, 'asset_transfer_incoming', 'Incoming Asset Transfer',
          `An asset "${assetName}" is being transferred to your department. Please accept the receipt to complete the process.`,
          '/dashboard/user/assets');
      }
    }
  },

  async onAssetTransactionCompleted(transaction: AssetTransaction, assetName: string): Promise<void> {
    const [initiator, fromHead] = await Promise.all([
      transaction.initiated_by ? getUserById(transaction.initiated_by) : null,
      transaction.from_dept_id ? getDeptHead(transaction.from_dept_id) : null,
    ]);
    const toHead = transaction.type === 'transfer' && transaction.to_dept_id ? await getDeptHead(transaction.to_dept_id) : null;
    
    await sendNotification({
      type: 'asset_transaction_completed',
      title: `Asset ${transaction.type.charAt(0).toUpperCase() + transaction.type.slice(1)} Completed`,
      message: `The ${transaction.type} process for asset "${assetName}" has been successfully completed.`,
      link: '/dashboard/user/assets',
      recipients: buildRecipients(initiator, fromHead, toHead),
    });
  },

  // ─── Security Notifications ─────────────────────────────────────────────

  async onPasswordChanged(userId: string): Promise<void> {
    const user = await getUserById(userId);
    if (user) {
      await notifyUser(user, 'password_changed', 'Password Changed Successfully',
        'Your password has been changed successfully. If you did not make this change, please contact an administrator immediately.',
        '/dashboard/user');
    }
  },

  async onPasswordResetCompleted(userId: string): Promise<void> {
    const user = await getUserById(userId);
    if (user) {
      await notifyUser(user, 'password_reset_completed', 'Password Reset Completed',
        'Your password has been reset successfully. If you did not request this reset, please contact an administrator immediately.',
        '/dashboard/user');
    }
  },

  // ─── Proactive checks ────────────────────────────────────────────────────

  async checkDelayedProjects(): Promise<void> {
    const today = new Date().toISOString().split('T')[0];
    const delayed = await db('projects').where('end_date', '<', today).whereNotIn('status', ['completed', 'cancelled', 'terminated', 'delayed']);
    if (delayed.length === 0) return;

    const systemUser = await db('users').where({ role: 'admin' }).first('id');
    const systemUserId = systemUser?.id;

    for (const p of delayed) {
      await db('projects').where({ id: p.id }).update({ status: 'delayed', updated_at: db.fn.now() });
      if (systemUserId) {
        await db('project_activity').insert({
          project_id: p.id, action: 'status_change', from_status: p.status, to_status: 'delayed',
          description: 'Project automatically marked as delayed by system (end date passed)',
          performed_by: systemUserId, details: JSON.stringify({ reason: 'auto_delay' })
        });
      }
      await this.onProjectStatusChanged({ ...p, status: 'delayed' });
    }
  },

  async checkStagnantRequisitions(): Promise<void> {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const stagnant = await db('requisitions').whereIn('status', ['pending', 'reviewed']).where('created_at', '<', sevenDaysAgo.toISOString());

    for (const r of stagnant) {
      const [deptHead, admins] = await Promise.all([getDeptHead(r.department_id), getAllAdmins()]);
      await sendNotification({
        type: 'stagnant_requisition',
        title: 'Stagnant Requisition Alert',
        message: `Requisition ${r.requisition_number} — "${r.item_description}" has been pending for over 7 days. Action is required.`,
        link: '/dashboard/admin/requisitions',
        recipients: buildRecipients(deptHead, admins),
      });
    }
  },
};
