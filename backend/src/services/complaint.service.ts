import { ComplaintModel, ComplaintStatus, CreateComplaintInput, CommitteeMember, AttachmentType } from '../models/Complaint.js';
import { ComplaintCategoryModel } from '../models/ComplaintCategory.js';
import { StaffModel } from '../models/Staff.js';
import { NotificationService } from './notification.service.js';
import db from '../config/db.config.js';

const VALID_STATUS_TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  submitted: ['resolved'],
  resolved: ['closed'],
  closed: [],
};

const COMPLAINT_ACCESS_ROLES = ['admin', 'COMPLAINT_OFFICER'];

export const ComplaintService = {
  async getStaffIdByUserId(userId: string, departmentId?: string): Promise<string | null> {
    const staff = await StaffModel.findByUser(userId);
    
    if (!staff || staff.length === 0) return null;
    
    if (departmentId) {
      const deptStaff = staff.find(s => s.department_id === departmentId);
      return deptStaff?.id || null;
    }
    
    return staff[0].id;
  },

  async getCategories() {
    return ComplaintCategoryModel.findAll();
  },

  hasComplaintAccess(userRole: string, staffRoles?: string[]): boolean {
    if (userRole === 'admin') return true;
    return staffRoles?.some(role => COMPLAINT_ACCESS_ROLES.includes(role)) || false;
  },

  async createComplaint(input: CreateComplaintInput, userId: string) {
    const staffId = await this.getStaffIdByUserId(userId);
    if (!staffId) {
      throw new Error('User is not a staff member');
    }

    // Use transaction to ensure atomicity
    const complaint = await db.transaction(async (trx) => {
      // Create complaint within transaction
      const [complaint] = await trx('complaints')
        .insert({
          complaint_number: await this.getNextComplaintNumber(new Date(), trx),
          citizen_contact: JSON.stringify(input.citizen_contact),
          description: input.description,
          location: JSON.stringify(input.location),
          category_id: input.category_id,
          priority: input.priority || 'medium',
          department_id: input.department_id,
          status: 'submitted',
          complaint_officer_id: staffId,
        })
        .returning('*');

      // Add activity within same transaction
      await trx('complaint_activity').insert({
        complaint_id: complaint.id,
        actor_id: staffId,
        action: 'complaint_submitted',
        comment: 'Complaint submitted by complaint officer',
      });

      return complaint;
    });

    // Send notification outside transaction (non-critical)
    try {
      await NotificationService.onComplaintSubmitted({
        id: complaint.id,
        complaint_number: complaint.complaint_number,
        description: complaint.description,
        department_id: complaint.department_id || '',
      });
    } catch (err) {
      console.error('Notification error (non-critical):', err);
    }

    return complaint;
  },

  async getNextComplaintNumber(date: Date, trx?: any): Promise<string> {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    const prefix = `CMP-${year}-${month}-${day}-`;

    let lastNumber = 0;

    if (trx) {
      const result = await trx.raw(
        `SELECT complaint_number FROM complaints WHERE complaint_number LIKE ? ORDER BY complaint_number DESC LIMIT 1 FOR UPDATE`,
        [`${prefix}%`]
      );
      const rows = result.rows || result;
      if (rows && rows.length > 0) {
        const lastNum = parseInt(rows[0].complaint_number.replace(prefix, ''), 10);
        lastNumber = lastNum;
      }
    } else {
      const lastComplaint = await db<{ complaint_number: string }>('complaints')
        .where('complaint_number', 'like', `${prefix}%`)
        .orderBy('complaint_number', 'desc')
        .first();

      if (lastComplaint) {
        const lastNum = parseInt(lastComplaint.complaint_number.replace(prefix, ''), 10);
        lastNumber = lastNum;
      }
    }

    const nextNumber = lastNumber + 1;
    return `${prefix}${nextNumber.toString().padStart(3, '0')}`;
  },

  async getComplaint(id: number) {
    const complaint = await ComplaintModel.findById(id);
    if (!complaint) {
      throw new Error('Complaint not found');
    }
    
    const attachments = await ComplaintModel.getAttachments(id);
    const activity = await ComplaintModel.getActivity(id);
    
    return {
      ...complaint,
      attachments,
      activity,
    };
  },

  async listComplaints(filters?: {
    status?: ComplaintStatus;
    department_id?: string;
    category_id?: string;
    priority?: string;
    userId?: string;
    userRole?: string;
    staffRoles?: string[];
  }) {
    const { userRole, staffRoles } = filters || {};
    
    const filterObj: any = {};
    
    if (filters?.status) filterObj.status = filters.status;
    if (filters?.department_id) filterObj.department_id = filters.department_id;
    if (filters?.category_id) filterObj.category_id = filters.category_id;
    if (filters?.priority) filterObj.priority = filters.priority;
    
    if (userRole !== 'admin' && !staffRoles?.includes('COMPLAINT_OFFICER')) {
      filterObj.limit = 0;
    }

    return ComplaintModel.findAll(filterObj);
  },

  async getFilterCounts() {
    const [departmentCounts, categoryCounts, statusCounts] = await Promise.all([
      // Count by department
      db('complaints')
        .select('department_id')
        .count('* as count')
        .whereNull('deleted_at')
        .groupBy('department_id'),

      // Count by category
      db('complaints')
        .select('category_id')
        .count('* as count')
        .whereNull('deleted_at')
        .groupBy('category_id'),

      // Count by status
      db('complaints')
        .select('status')
        .count('* as count')
        .whereNull('deleted_at')
        .groupBy('status')
    ]);

    return {
      byDepartment: departmentCounts,
      byCategory: categoryCounts,
      byStatus: statusCounts
    };
  },

  async resolveComplaint(
    complaintId: number,
    resolutionDetails: string,
    userId: string,
    documents?: { file_path: string; description: string }[]
  ) {
    const complaint = await ComplaintModel.findById(complaintId);
    if (!complaint) {
      throw new Error('Complaint not found');
    }

    if (!this.canTransition(complaint.status, 'resolved')) {
      throw new Error(`Cannot resolve complaint in status: ${complaint.status}`);
    }

    const hasResolutionDocs = await ComplaintModel.hasResolutionDocuments(complaintId);
    if (!hasResolutionDocs && (!documents || documents.length === 0)) {
      throw new Error('At least one resolution document is required before resolving a complaint');
    }

    const staffId = await this.getStaffIdByUserId(userId);
    if (!staffId) {
      throw new Error('User is not a staff member');
    }

    // Use transaction for atomicity
    const updated = await db.transaction(async (trx) => {
      // Update complaint status within transaction
      const [updated] = await trx('complaints')
        .where({ id: complaintId })
        .update({
          status: 'resolved',
          resolution_details: resolutionDetails,
          resolved_by: staffId,
          resolved_at: trx.fn.now(),
          updated_at: trx.fn.now(),
        })
        .returning('*');

      // Add activity within same transaction
      await trx('complaint_activity').insert({
        complaint_id: complaintId,
        actor_id: staffId,
        action: 'complaint_resolved',
        comment: `Complaint resolved: ${resolutionDetails}`,
      });

      return updated;
    });

    // Send notification outside transaction (non-critical)
    try {
      await NotificationService.onComplaintResolved({
        complaint_number: complaint.complaint_number,
        description: complaint.description,
        department_id: complaint.department_id || '',
        resolution: resolutionDetails,
      });
    } catch (err) {
      console.error('Notification error (non-critical):', err);
    }

    return updated;
  },

  async closeComplaint(complaintId: number, userId: string, userRole?: string, comment?: string) {
    const complaint = await ComplaintModel.findById(complaintId);
    if (!complaint) {
      throw new Error('Complaint not found');
    }

    if (!this.canTransition(complaint.status, 'closed')) {
      throw new Error(`Cannot close complaint in status: ${complaint.status}`);
    }

    const staffId = await this.getStaffIdByUserId(userId);
    
    if (!staffId && userRole !== 'admin') {
      throw new Error('User is not a staff member');
    }

    // Use transaction for atomicity
    const updated = await db.transaction(async (trx) => {
      // Update complaint status within transaction
      // Note: closed_by references staff table, so only store staffId
      // Admins without staff records will have closed_by = null
      const [updated] = await trx('complaints')
        .where({ id: complaintId })
        .update({
          status: 'closed',
          closed_by: staffId, // Only staffId, not userId (foreign key constraint)
          closed_at: trx.fn.now(),
          updated_at: trx.fn.now(),
        })
        .returning('*');

      // Add activity within same transaction
      await trx('complaint_activity').insert({
        complaint_id: complaintId,
        actor_id: staffId || null,
        action: 'complaint_closed',
        comment: comment || 'Complaint closed',
      });

      return updated;
    });

    // Send notification outside transaction (non-critical)
    try {
      await NotificationService.onComplaintClosed({
        complaint_number: complaint.complaint_number,
        description: complaint.description,
        department_id: complaint.department_id || '',
      });
    } catch (err) {
      console.error('Notification error (non-critical):', err);
    }

    return updated;
  },

  async updateComplaint(complaintId: number, updates: Partial<CreateComplaintInput>, userId: string) {
    const complaint = await ComplaintModel.findById(complaintId);
    if (!complaint) {
      throw new Error('Complaint not found');
    }

    const staffId = await this.getStaffIdByUserId(userId);

    const updated = await db.transaction(async (trx) => {
      const result = await ComplaintModel.update(complaintId, updates, trx);

      if (staffId) {
        await ComplaintModel.addActivity(
          complaintId,
          'complaint_updated',
          staffId,
          'Complaint details updated',
          undefined,
          trx
        );
      }

      return result;
    });

    return updated;
  },

  async updateHandlingInfo(
    complaintId: number,
    data: {
      committee_members?: CommitteeMember[];
      handling_notes?: string;
    },
    userId: string
  ) {
    const complaint = await ComplaintModel.findById(complaintId);
    if (!complaint) {
      throw new Error('Complaint not found');
    }

    const staffId = await this.getStaffIdByUserId(userId);

    const updated = await db.transaction(async (trx) => {
      const result = await ComplaintModel.update(complaintId, data, trx);

      if (staffId) {
        let activityMessage = 'Handling information updated';
        if (data.committee_members) {
          activityMessage += ` - Committee members: ${data.committee_members.map(m => m.name).join(', ')}`;
        }
        await ComplaintModel.addActivity(
          complaintId,
          'handling_info_updated',
          staffId,
          activityMessage,
          undefined,
          trx
        );
      }

      return result;
    });

    return updated;
  },

  async addCommitteeMember(complaintId: number, member: CommitteeMember, userId: string) {
    const complaint = await ComplaintModel.findById(complaintId);
    if (!complaint) {
      throw new Error('Complaint not found');
    }

    const staffId = await this.getStaffIdByUserId(userId);
    if (!staffId) {
      throw new Error('User is not a staff member');
    }

    const currentMembers = complaint.committee_members || [];
    const updatedMembers = [...currentMembers, member];

    // Use transaction for atomicity
    const updated = await db.transaction(async (trx) => {
      // Update committee members within transaction
      const [updated] = await trx('complaints')
        .where({ id: complaintId })
        .update({
          committee_members: JSON.stringify(updatedMembers),
          updated_at: trx.fn.now(),
        })
        .returning('*');

      // Add activity within same transaction
      await trx('complaint_activity').insert({
        complaint_id: complaintId,
        actor_id: staffId,
        action: 'committee_member_added',
        comment: `Committee member added: ${member.name}${member.role ? ` (${member.role})` : ''}`,
      });

      return updated;
    });

    return updated;
  },

  async removeCommitteeMember(complaintId: number, memberIndex: number, userId: string) {
    const complaint = await ComplaintModel.findById(complaintId);
    if (!complaint) {
      throw new Error('Complaint not found');
    }

    const staffId = await this.getStaffIdByUserId(userId);
    if (!staffId) {
      throw new Error('User is not a staff member');
    }

    const currentMembers = complaint.committee_members || [];
    const removedMember = currentMembers[memberIndex];
    if (!removedMember) {
      throw new Error('Committee member not found');
    }

    const updatedMembers = currentMembers.filter((_, index) => index !== memberIndex);

    // Use transaction for atomicity
    const updated = await db.transaction(async (trx) => {
      // Update committee members within transaction
      const [updated] = await trx('complaints')
        .where({ id: complaintId })
        .update({
          committee_members: JSON.stringify(updatedMembers),
          updated_at: trx.fn.now(),
        })
        .returning('*');

      // Add activity within same transaction
      await trx('complaint_activity').insert({
        complaint_id: complaintId,
        actor_id: staffId,
        action: 'committee_member_removed',
        comment: `Committee member removed: ${removedMember.name}`,
      });

      return updated;
    });

    return updated;
  },

  async updateCommitteeMember(complaintId: number, memberIndex: number, member: CommitteeMember, userId: string) {
    const complaint = await ComplaintModel.findById(complaintId);
    if (!complaint) {
      throw new Error('Complaint not found');
    }

    const staffId = await this.getStaffIdByUserId(userId);
    if (!staffId) {
      throw new Error('User is not a staff member');
    }

    const currentMembers = complaint.committee_members || [];
    const oldMember = currentMembers[memberIndex];
    if (!oldMember) {
      throw new Error('Committee member not found');
    }

    // Update the member at the specified index
    const updatedMembers = [...currentMembers];
    updatedMembers[memberIndex] = member;

    // Use transaction for atomicity
    const updated = await db.transaction(async (trx) => {
      // Update committee members within transaction
      const [updated] = await trx('complaints')
        .where({ id: complaintId })
        .update({
          committee_members: JSON.stringify(updatedMembers),
          updated_at: trx.fn.now(),
        })
        .returning('*');

      // Add activity within same transaction
      await trx('complaint_activity').insert({
        complaint_id: complaintId,
        actor_id: staffId,
        action: 'committee_member_updated',
        comment: `Committee member updated: ${oldMember.name} → ${member.name}${member.role ? ` (${member.role})` : ''}`,
        details: JSON.stringify({
          old: oldMember,
          new: member,
          index: memberIndex
        }),
      });

      return updated;
    });

    return updated;
  },

  async addAttachment(
    complaintId: number,
    filePath: string,
    description: string,
    type: AttachmentType,
    userId: string
  ) {
    const complaint = await ComplaintModel.findById(complaintId);
    if (!complaint) {
      throw new Error('Complaint not found');
    }

    const staffId = await this.getStaffIdByUserId(userId);
    if (!staffId) {
      throw new Error('User is not a staff member');
    }

    // Use transaction for atomicity
    const attachment = await db.transaction(async (trx) => {
      // Add attachment within transaction
      const [attachment] = await trx('complaint_attachments')
        .insert({
          complaint_id: complaintId,
          file_path: filePath,
          description,
          type,
        })
        .returning('*');

      // Add activity within same transaction
      await trx('complaint_activity').insert({
        complaint_id: complaintId,
        actor_id: staffId,
        action: 'attachment_added',
        comment: `Attachment added: ${filePath.split('/').pop()} (${type})`,
      });

      return attachment;
    });

    return attachment;
  },

  async deleteAttachment(complaintId: number, attachmentId: number, userId: string) {
    const staffId = await this.getStaffIdByUserId(userId);
    return ComplaintModel.deleteAttachment(attachmentId, staffId || undefined);
  },

  async deleteComplaint(complaintId: number, userId?: string, reason?: string) {
    const complaint = await ComplaintModel.findById(complaintId);
    if (!complaint) {
      throw new Error('Complaint not found');
    }

    return ComplaintModel.delete(complaintId, userId || '', reason);
  },

  async restoreComplaint(complaintId: number) {
    const complaint = await ComplaintModel.findById(complaintId, true);
    if (!complaint) {
      throw new Error('Complaint not found');
    }

    return ComplaintModel.restore(complaintId);
  },

  async getDeletedComplaints() {
    return ComplaintModel.findDeleted();
  },

  async getStats(departmentId?: string) {
    return ComplaintModel.getStats(departmentId);
  },

  canTransition(currentStatus: ComplaintStatus, newStatus: ComplaintStatus): boolean {
    return VALID_STATUS_TRANSITIONS[currentStatus]?.includes(newStatus) || false;
  },
};