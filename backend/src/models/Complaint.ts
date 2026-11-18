import db from '../config/db.config.js';

export type ComplaintStatus = 'submitted' | 'resolved' | 'closed';
export type ComplaintPriority = 'low' | 'medium' | 'high' | 'urgent';
export type AttachmentType = 'submission' | 'resolution' | 'supporting_evidence' | 'other';

export interface CommitteeMember {
  name: string;
  role?: string;
  contact?: string;
}

export interface Complaint {
  id: number;
  complaint_number: string;
  citizen_contact: any;
  description: string;
  location: any;
  status: ComplaintStatus;
  category_id?: string;
  category_name?: string;
  priority: ComplaintPriority;
  department_id?: string;
  department_name?: string;
  complaint_officer_id?: string;
  complaint_officer_name?: string;
  committee_members?: CommitteeMember[];
  resolution_details?: string;
  handling_notes?: string;
  resolution?: string;
  resolved_at?: Date;
  resolved_by?: string;
  resolved_by_name?: string;
  closed_at?: Date;
  closed_by?: string;
  closed_by_name?: string;
  created_at: Date;
  updated_at: Date;
  attachments?: ComplaintAttachment[];
  activity?: ComplaintActivity[];
}

export interface ComplaintAttachment {
  id: number;
  complaint_id: number;
  file_path: string;
  description?: string;
  type: AttachmentType;
  created_at: Date;
}

export interface ComplaintActivity {
  id: number;
  complaint_id: number;
  actor_id?: string;
  actor_name?: string;
  action: string;
  comment?: string;
  created_at: Date;
}

export interface CreateComplaintInput {
  citizen_contact: { name: string; phone: string; email?: string };
  description: string;
  location: { address: string; ward?: string; coordinates?: [number, number] };
  category_id?: string;
  priority?: ComplaintPriority;
  department_id?: string;
}

export interface UpdateComplaintInput {
  citizen_contact?: any;
  description?: string;
  location?: any;
  category_id?: string;
  priority?: ComplaintPriority;
  department_id?: string;
  status?: ComplaintStatus;
  complaint_officer_id?: string | null;
  committee_members?: CommitteeMember[];
  resolution_details?: string;
  handling_notes?: string;
  resolution?: string;
  resolved_at?: Date;
  resolved_by?: string | null;
  closed_at?: Date;
  closed_by?: string | null;
}

export const ComplaintModel = {
  async findById(id: number, includeDeleted = false): Promise<Complaint | undefined> {
    let query = db('complaints')
      .select(
        'complaints.*',
        'departments.name as department_name',
        'categories.name as category_name',
        'officer_user.full_name as complaint_officer_name',
        'resolver_user.full_name as resolved_by_name',
        'closer_user.full_name as closed_by_name'
      )
      .leftJoin('departments', 'complaints.department_id', 'departments.id')
      .leftJoin('complaint_categories as categories', 'complaints.category_id', 'categories.id')
      .leftJoin('staff as officer', 'complaints.complaint_officer_id', 'officer.id')
      .leftJoin('users as officer_user', 'officer.user_id', 'officer_user.id')
      .leftJoin('staff as resolver', 'complaints.resolved_by', 'resolver.id')
      .leftJoin('users as resolver_user', 'resolver.user_id', 'resolver_user.id')
      .leftJoin('staff as closer', 'complaints.closed_by', 'closer.id')
      .leftJoin('users as closer_user', 'closer.user_id', 'closer_user.id')
      .where('complaints.id', id);
    
    if (!includeDeleted) {
      query = query.whereNull('complaints.deleted_at');
    }
    
    return query.first();
  },

  async findAll(filters?: {
    status?: ComplaintStatus;
    department_id?: string;
    category_id?: string;
    priority?: ComplaintPriority;
    complaint_officer_id?: string;
  }, includeDeleted = false): Promise<Complaint[]> {
    let query = db('complaints')
      .select(
        'complaints.*',
        'departments.name as department_name',
        'categories.name as category_name',
        'officer_user.full_name as complaint_officer_name'
      )
      .leftJoin('departments', 'complaints.department_id', 'departments.id')
      .leftJoin('complaint_categories as categories', 'complaints.category_id', 'categories.id')
      .leftJoin('staff as officer', 'complaints.complaint_officer_id', 'officer.id')
      .leftJoin('users as officer_user', 'officer.user_id', 'officer_user.id')
      .orderBy('complaints.created_at', 'desc');

    if (!includeDeleted) {
      query = query.whereNull('complaints.deleted_at');
    }

    if (filters?.status) query = query.where('complaints.status', filters.status);
    if (filters?.department_id) query = query.where('complaints.department_id', filters.department_id);
    if (filters?.category_id) query = query.where('complaints.category_id', filters.category_id);
    if (filters?.priority) query = query.where('complaints.priority', filters.priority);
    if (filters?.complaint_officer_id) {
      if (Array.isArray(filters.complaint_officer_id)) {
        query = query.whereIn('complaints.complaint_officer_id', filters.complaint_officer_id);
      } else {
        query = query.where('complaints.complaint_officer_id', filters.complaint_officer_id);
      }
    }

    return query;
  },

  async findByDepartment(departmentId: string, includeDeleted = false): Promise<Complaint[]> {
    return this.findAll({ department_id: departmentId }, includeDeleted);
  },

  async findByOfficer(officerId: string, includeDeleted = false): Promise<Complaint[]> {
    return this.findAll({ complaint_officer_id: officerId }, includeDeleted);
  },

  async create(input: CreateComplaintInput, complaintOfficerId: string): Promise<Complaint> {
    const complaintNumber = await this.getNextComplaintNumber(new Date());

    const [complaint] = await db('complaints')
      .insert({
        complaint_number: complaintNumber,
        citizen_contact: JSON.stringify(input.citizen_contact),
        description: input.description,
        location: JSON.stringify(input.location),
        category_id: input.category_id,
        priority: input.priority || 'medium',
        department_id: input.department_id,
        status: 'submitted',
        complaint_officer_id: complaintOfficerId,
      })
      .returning('*');

    return complaint;
  },

  async update(id: number, updates: UpdateComplaintInput, trx?: any): Promise<Complaint | undefined> {
    const updateData: any = { ...updates, updated_at: db.fn.now() };

    if (updates.citizen_contact) {
      updateData.citizen_contact = JSON.stringify(updates.citizen_contact);
    }
    if (updates.location) {
      updateData.location = JSON.stringify(updates.location);
    }
    if (updates.committee_members) {
      updateData.committee_members = JSON.stringify(updates.committee_members);
    }

    const [complaint] = await (trx || db)('complaints')
      .where({ id })
      .update(updateData)
      .returning('*');

    return complaint;
  },

  async resolve(id: number, resolvedBy: string, resolutionDetails: string): Promise<Complaint | undefined> {
    const [complaint] = await db('complaints')
      .where({ id })
      .update({
        status: 'resolved',
        resolution_details: resolutionDetails,
        resolved_by: resolvedBy,
        resolved_at: db.fn.now(),
        updated_at: db.fn.now(),
      })
      .returning('*');

    return complaint;
  },

  async close(id: number, closedBy: string): Promise<Complaint | undefined> {
    const [complaint] = await db('complaints')
      .where({ id })
      .update({
        status: 'closed',
        closed_by: closedBy,
        closed_at: db.fn.now(),
        updated_at: db.fn.now(),
      })
      .returning('*');

    return complaint;
  },

  async delete(id: number, userId: string, reason?: string): Promise<boolean> {
    const existing = await db('complaints').where({ id }).first();
    if (!existing) return false;

    await db.transaction(async (trx) => {
      await trx('complaints')
        .where({ id })
        .update({
          deleted_at: new Date(),
          deleted_by: userId,
        });

      await trx('complaint_attachments')
        .where({ complaint_id: id })
        .whereNull('deleted_at')
        .update({ deleted_at: new Date() });

      await trx('deleted_items').insert({
        entity_type: 'complaint',
        entity_id: id.toString(),
        deleted_by: userId,
        original_data: JSON.stringify(existing),
        deletion_reason: reason || null,
        deleted_at: new Date(),
      });

      await trx('complaint_activity').insert({
        complaint_id: id,
        actor_id: userId,
        action: 'deleted',
        comment: `Complaint "${existing.complaint_number}" deleted. Reason: ${reason || 'Not provided'}`,
      });
    });

    return true;
  },

  async restore(id: number, userId?: string): Promise<boolean> {
    let restored = 0;
    await db.transaction(async (trx) => {
      restored = await trx('complaints')
        .where({ id })
        .update({
          deleted_at: null,
          deleted_by: null,
        });

      if (restored > 0) {
        await trx('complaint_attachments')
          .where({ complaint_id: id })
          .whereNotNull('deleted_at')
          .update({ deleted_at: null });

        await trx('deleted_items')
          .where({ entity_type: 'complaint', entity_id: id.toString() })
          .delete();
        
        if (userId) {
          const complaint = await trx('complaints').where({ id }).first();
          if (complaint) {
            await trx('complaint_activity').insert({
              complaint_id: id,
              actor_id: userId,
              action: 'restored',
              comment: `Complaint "${complaint.complaint_number}" restored`,
              details: JSON.stringify({ complaint_number: complaint.complaint_number }),
            });
          }
        }
      }
    });

    return restored > 0;
  },

  async findDeleted(): Promise<Complaint[]> {
    return db('complaints')
      .select(
        'complaints.*',
        'departments.name as department_name',
        'categories.name as category_name',
        'deleted_user.full_name as deleted_by_name'
      )
      .leftJoin('departments', 'complaints.department_id', 'departments.id')
      .leftJoin('complaint_categories as categories', 'complaints.category_id', 'categories.id')
      .leftJoin('users as deleted_user', 'complaints.deleted_by', 'deleted_user.id')
      .whereNotNull('complaints.deleted_at')
      .orderBy('complaints.deleted_at', 'desc');
  },

  async getNextComplaintNumber(date: Date): Promise<string> {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    const prefix = `CMP-${year}-${month}-${day}-`;

    const lastComplaint = await db<{ complaint_number: string }>('complaints')
      .where('complaint_number', 'like', `${prefix}%`)
      .orderBy('complaint_number', 'desc')
      .first();

    let nextNumber = 1;
    if (lastComplaint) {
      const lastNum = parseInt(lastComplaint.complaint_number.replace(prefix, ''), 10);
      nextNumber = lastNum + 1;
    }

    return `${prefix}${nextNumber.toString().padStart(3, '0')}`;
  },

  async addActivity(
    complaintId: number,
    action: string,
    actorId: string | null,
    comment?: string,
    details?: any,
    trx?: any
  ): Promise<void> {
    await (trx || db)('complaint_activity').insert({
      complaint_id: complaintId,
      actor_id: actorId,
      action,
      comment,
      details: details ? JSON.stringify(details) : null,
    });
  },

  async getActivity(complaintId: number): Promise<any[]> {
    return db('complaint_activity')
      .select(
        'complaint_activity.*',
        'users.full_name as actor_name'
      )
      .leftJoin('staff', 'complaint_activity.actor_id', 'staff.id')
      .leftJoin('users', 'staff.user_id', 'users.id')
      .where('complaint_activity.complaint_id', complaintId)
      .orderBy('complaint_activity.created_at', 'asc');
  },

  async getAttachments(complaintId: number, includeDeleted = false): Promise<any[]> {
    let query = db('complaint_attachments')
      .where({ complaint_id: complaintId })
      .orderBy('created_at', 'asc');
    
    if (!includeDeleted) {
      query = query.whereNull('deleted_at');
    }
    
    return query;
  },

  async addAttachment(
    complaintId: number,
    filePath: string,
    description: string,
    type: AttachmentType
  ): Promise<any> {
    const [attachment] = await db('complaint_attachments')
      .insert({
        complaint_id: complaintId,
        file_path: filePath,
        description,
        type,
      })
      .returning('*');
    return attachment;
  },

  async deleteAttachment(id: number, userId?: string): Promise<boolean> {
    const attachment = await db('complaint_attachments').where({ id }).first();
    if (!attachment) return false;

    if (userId) {
      await db.transaction(async (trx) => {
        await trx('complaint_attachments')
          .where({ id })
          .update({
            deleted_at: new Date(),
          });

        await trx('complaint_activity').insert({
          complaint_id: attachment.complaint_id,
          actor_id: userId,
          action: 'attachment_deleted',
          comment: `Attachment "${attachment.file_path.split('/').pop()}" deleted`,
          details: JSON.stringify({ attachment_id: id, file_name: attachment.file_path.split('/').pop() }),
        });
      });
      return true;
    }
    const deleted = await db('complaint_attachments').where({ id }).del();
    return deleted > 0;
  },

  async restoreAttachment(id: number, userId?: string): Promise<boolean> {
    const attachment = await db('complaint_attachments').where({ id }).first();
    if (!attachment) return false;

    let restored = 0;
    await db.transaction(async (trx) => {
      restored = await trx('complaint_attachments')
        .where({ id })
        .update({
          deleted_at: null,
        });
      
      if (restored > 0 && userId) {
        await trx('complaint_activity').insert({
          complaint_id: attachment.complaint_id,
          actor_id: userId,
          action: 'attachment_restored',
          comment: `Attachment "${attachment.file_path.split('/').pop()}" restored`,
          details: JSON.stringify({ attachment_id: id, file_name: attachment.file_path.split('/').pop() }),
        });
      }
    });
    
    return restored > 0;
  },

  async hasResolutionDocuments(complaintId: number): Promise<boolean> {
    const count = await db('complaint_attachments')
      .where({ complaint_id: complaintId, type: 'resolution' })
      .whereNull('deleted_at')
      .count('* as count')
      .first();
    return Number(count?.count || 0) > 0;
  },

  async getStats(departmentId?: string, includeDeleted = false): Promise<any> {
    let query = db('complaints').select(
      db.raw('COUNT(*) as total'),
      db.raw("COUNT(*) FILTER (WHERE status = 'submitted') as submitted"),
      db.raw("COUNT(*) FILTER (WHERE status = 'resolved') as resolved"),
      db.raw("COUNT(*) FILTER (WHERE status = 'closed') as closed"),
      db.raw("COUNT(*) FILTER (WHERE priority = 'urgent') as urgent"),
      db.raw("COUNT(*) FILTER (WHERE priority = 'high') as high"),
      db.raw("AVG(EXTRACT(EPOCH FROM (resolved_at - created_at))/3600) as avg_resolution_hours")
    );

    if (!includeDeleted) {
      query = query.whereNull('deleted_at');
    }

    if (departmentId) {
      query = query.where('department_id', departmentId);
    }

    const result = await query.first();
    return result;
  },
};