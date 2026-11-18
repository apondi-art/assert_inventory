import { RequisitionModel, CreateRequisitionInput, RequisitionStatus, UpdateRequisitionInput } from '../models/Requisition.js';
import db from '../config/db.config.js';

export interface CreateRequisitionDTO {
  department_id: string;
  item_description: string;
  quantity: number;
  unit: string;
  estimated_budget: number;
  justification: string;
}

export interface UpdateRequisitionDTO {
  item_description?: string;
  quantity?: number;
  unit?: string;
  estimated_budget?: number;
  justification?: string;
  status?: RequisitionStatus;
  approved_by?: string | null;
  approved_at?: Date;
  rejected_by?: string | null;
  rejected_at?: Date;
  reviewed_by?: string | null;
  reviewed_reason?: string | null;
  reviewed_at?: Date;
  assigned_reviewer_id?: string | null;
  assigned_reviewer_at?: Date;
  assigned_reviewer_by?: string | null;
  rejection_reason?: string | null;
  implementation_started_by?: string | null;
  implementation_started_at?: Date;
  implementation_completed_by?: string | null;
  implementation_completed_at?: Date;
  implementation_completion_reason?: string | null;
  implementation_completion_files?: string | null;
  finance_action?: 'submit_for_approval' | 'reject';
  finance_action_by?: string | null;
  finance_action_at?: Date;
  finance_reason?: string | null;
}

export interface ListRequisitionsQuery {
  departmentId?: string;
  userId?: string;
  status?: string;
}

export const RequisitionService = {
  async create(input: CreateRequisitionDTO, userId: string): Promise<ReturnType<typeof RequisitionModel.findById>> {
    const requisition = await db.transaction(async (trx) => {
      const requisitionNumber = await RequisitionModel.getNextRequisitionNumber(new Date(), trx);

      const createInput: CreateRequisitionInput = {
        requisition_number: requisitionNumber,
        department_id: input.department_id,
        item_description: input.item_description,
        quantity: input.quantity,
        unit: input.unit,
        estimated_budget: input.estimated_budget,
        justification: input.justification,
        requested_by: userId,
      };

      return RequisitionModel.create(createInput);
    });

    return RequisitionModel.findById(requisition.id);
  },

  async getById(id: string) {
    return RequisitionModel.findById(id);
  },

  async list(query: ListRequisitionsQuery, user: { id: string; role: string; staffRoles?: string[] }, isAdmin: boolean, userDepartmentIds?: string[]) {
    // Admin sees all requisitions
    if (isAdmin) {
      return RequisitionModel.findAll(query.status);
    }

    // Get user's own requisitions
    const userRequisitions = await RequisitionModel.findByUser(user.id);

    // Get requisitions assigned to user for review (if user is an officer)
    let assignedRequisitionsQuery = db('requisitions')
      .select(
        'requisitions.*',
        'departments.name as department_name',
        'requested_user.full_name as requested_by_name',
        'approved_user.full_name as approved_by_name',
        'reviewed_user.full_name as reviewed_by_name',
        'assigned_reviewer_user.full_name as assigned_reviewer_name',
        'implementation_user.full_name as implementation_started_by_name',
        'finance_user.full_name as finance_action_by_name'
      )
      .leftJoin('departments', 'requisitions.department_id', 'departments.id')
      .leftJoin('users as requested_user', 'requisitions.requested_by', 'requested_user.id')
      .leftJoin('users as approved_user', 'requisitions.approved_by', 'approved_user.id')
      .leftJoin('users as reviewed_user', 'requisitions.reviewed_by', 'reviewed_user.id')
      .leftJoin('users as assigned_reviewer_user', 'requisitions.assigned_reviewer_id', 'assigned_reviewer_user.id')
      .leftJoin('users as implementation_user', 'requisitions.implementation_started_by', 'implementation_user.id')
      .leftJoin('users as finance_user', 'requisitions.finance_action_by', 'finance_user.id')
      .where('requisitions.assigned_reviewer_id', user.id)
      .whereNull('requisitions.deleted_at')
      .orderBy('requisitions.created_at', 'desc');

    if (query.status) {
      assignedRequisitionsQuery = assignedRequisitionsQuery.where('requisitions.status', query.status);
    }

    const assignedRequisitions = await assignedRequisitionsQuery;

    // Dept head sees all requisitions in their department
    if (userDepartmentIds && userDepartmentIds.length > 0 && user.role === 'dept_head') {
      const deptRequisitions = await RequisitionModel.findByDepartments(userDepartmentIds, query.status);
      // Merge and remove duplicates
      const allReqs = [...userRequisitions, ...deptRequisitions];
      const uniqueReqs = allReqs.filter((req, index, self) =>
        index === self.findIndex(r => r.id === req.id)
      );
      return uniqueReqs;
    }

    // Finance Controller sees all requisitions (same as admin)
    if (user.staffRoles?.includes('FINANCE_CONTROLLER')) {
      return RequisitionModel.findAll(query.status);
    }

    // For regular officers: combine own requisitions + assigned requisitions
    if (user.staffRoles?.includes('OFFICER') || user.staffRoles?.includes('INITIATOR')) {
      const allReqs = [...userRequisitions, ...assignedRequisitions];
      // Remove duplicates
      const uniqueReqs = allReqs.filter((req, index, self) =>
        index === self.findIndex(r => r.id === req.id)
      );
      return uniqueReqs;
    }

    // Default: return user's own requisitions
    return userRequisitions;
  },

  async update(id: string, input: UpdateRequisitionDTO, userId?: string, editReason?: string, _userRole?: string) {
    const existing = await RequisitionModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Requisition not found' };
    }

    // Check if user can edit this requisition
    // Finance rejection now returns to 'initiated' status, allowing full edits
    const editableStatuses = ['initiated', 'rejected'];

    if (userId && !editableStatuses.includes(existing.status)) {
      throw { status: 400, message: 'Requisition can only be edited in initiated or rejected status' };
    }

    const updateInput: UpdateRequisitionInput = {
      item_description: input.item_description,
      quantity: input.quantity,
      unit: input.unit,
      estimated_budget: input.estimated_budget,
      justification: input.justification,
    };

    // Pass userId and reason for audit logging
    await RequisitionModel.update(id, updateInput, userId, editReason);
    return RequisitionModel.findById(id);
  },

  async getAuditTrail(id: string) {
    const existing = await RequisitionModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Requisition not found' };
    }

    return RequisitionModel.getAuditTrail(id);
  },

  async submit(id: string, userId: string) {
    const existing = await RequisitionModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Requisition not found' };
    }

    if (!['initiated', 'rejected'].includes(existing.status)) {
      throw { status: 400, message: 'Can only submit initiated or rejected requisitions' };
    }

    await db.transaction(async (trx) => {
      await RequisitionModel.update(id, {
        status: 'submitted',
      } as UpdateRequisitionInput, undefined, undefined, trx);

      await RequisitionModel.addAudit(id, 'SUBMITTED', userId, undefined, trx);
    });

    return RequisitionModel.findById(id);
  },

  async assignReviewer(id: string, officerId: string, assignedBy: string): Promise<ReturnType<typeof RequisitionModel.findById>> {
    const existing = await RequisitionModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Requisition not found' };
    }

    if (existing.status !== 'submitted') {
      throw { status: 400, message: 'Can only assign reviewer to submitted requisitions' };
    }

    // Verify the officer exists and has OFFICER role
    const officer = await db('staff')
      .join('users', 'users.id', 'staff.user_id')
      .where({ 'staff.user_id': officerId })
      .whereRaw("staff.roles::text LIKE '%OFFICER%'")
      .first('users.id', 'users.full_name');

    if (!officer) {
      throw { status: 400, message: 'Selected user must have OFFICER role to review requisitions' };
    }

    // Don't allow assigning the initiator as reviewer
    if (officerId === existing.requested_by) {
      throw { status: 400, message: 'Cannot assign the initiator to review their own requisition' };
    }

    await db.transaction(async (trx) => {
      await RequisitionModel.update(id, {
        assigned_reviewer_id: officerId,
        assigned_reviewer_at: new Date(),
        assigned_reviewer_by: assignedBy,
      } as UpdateRequisitionInput, undefined, undefined, trx);

      await RequisitionModel.addAudit(id, 'REVIEWER_ASSIGNED', assignedBy, {
        assigned_officer_id: officerId,
        assigned_officer_name: officer.full_name
      }, trx);
    });

    return RequisitionModel.findById(id);
  },

  async review(id: string, userId: string, reason: string) {
    const existing = await RequisitionModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Requisition not found' };
    }

    if (existing.status !== 'submitted') {
      throw { status: 400, message: 'Can only review submitted requisitions' };
    }

    // Check if user is the assigned reviewer
    if (existing.assigned_reviewer_id !== userId) {
      throw { status: 403, message: 'Only the assigned reviewer can review this requisition' };
    }

    // Check if user is NOT the initiator (no self-review)
    if (userId === existing.requested_by) {
      throw { status: 403, message: 'You cannot review your own requisition' };
    }

    await db.transaction(async (trx) => {
      await RequisitionModel.update(id, {
        status: 'reviewed',
        reviewed_by: userId,
        reviewed_reason: reason,
        reviewed_at: new Date(),
      } as UpdateRequisitionInput, undefined, undefined, trx);

      await RequisitionModel.addAudit(id, 'REVIEWED', userId, { reason }, trx);
    });

    return RequisitionModel.findById(id);
  },

  async rejectReview(id: string, userId: string, reason: string) {
    const existing = await RequisitionModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Requisition not found' };
    }

    if (existing.status !== 'submitted') {
      throw { status: 400, message: 'Can only reject submitted requisitions' };
    }

    // Check if user is the assigned reviewer
    if (existing.assigned_reviewer_id !== userId) {
      throw { status: 403, message: 'Only the assigned reviewer can reject this requisition' };
    }

    // Check if user is NOT the initiator (no self-review)
    if (userId === existing.requested_by) {
      throw { status: 403, message: 'You cannot reject your own requisition' };
    }

    await db.transaction(async (trx) => {
      // Return to rejected status with rejection reason
      await RequisitionModel.update(id, {
        status: 'rejected',
        rejection_reason: reason,
        rejected_by: userId,
        rejected_at: new Date(),
        // Clear the reviewer assignment
        assigned_reviewer_id: undefined,
        assigned_reviewer_at: undefined,
        assigned_reviewer_by: undefined,
      } as UpdateRequisitionInput, undefined, undefined, trx);

      await RequisitionModel.addAudit(id, 'REVIEW_REJECTED', userId, {
        reason,
        returned_to_status: 'rejected'
      }, trx);
    });

    return RequisitionModel.findById(id);
  },

  async approve(id: string, userId: string, reason: string) {
    const existing = await RequisitionModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Requisition not found' };
    }

    // Only admin can approve, and only from pending_approval status
    if (existing.status !== 'pending_approval') {
      throw { status: 400, message: 'Can only approve requisitions pending approval' };
    }

    await db.transaction(async (trx) => {
      await RequisitionModel.update(id, {
        status: 'awarded',
        approved_by: userId,
        approved_at: new Date(),
      } as UpdateRequisitionInput, undefined, undefined, trx);

      await RequisitionModel.addAudit(id, 'ADMIN_APPROVED', userId, { reason }, trx);
    });

    return RequisitionModel.findById(id);
  },

  async reject(id: string, userId: string, reason: string) {
    const existing = await RequisitionModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Requisition not found' };
    }

    if (existing.status !== 'pending_approval') {
      throw { status: 400, message: 'Can only reject requisitions pending approval' };
    }

    await db.transaction(async (trx) => {
      // Admin rejection returns to 'rejected' status
      await RequisitionModel.update(id, {
        status: 'rejected',
        rejection_reason: reason,
        rejected_by: userId,
        rejected_at: new Date(),
        // Clear all approval-related fields
        reviewed_by: undefined,
        reviewed_at: undefined,
        reviewed_reason: undefined,
        finance_action: undefined,
        finance_action_by: undefined,
        finance_action_at: undefined,
        finance_reason: undefined,
      }, undefined, undefined, trx);

      await RequisitionModel.addAudit(id, 'ADMIN_REJECTED_RETURNED', userId, {
        reason,
        returned_to_status: 'rejected'
      }, trx);
    });

    return RequisitionModel.findById(id);
  },

  async startImplementation(id: string, userId: string) {
    const existing = await RequisitionModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Requisition not found' };
    }

    if (existing.status !== 'awarded') {
      throw { status: 400, message: 'Can only start implementation for awarded requisitions' };
    }

    await db.transaction(async (trx) => {
      await RequisitionModel.update(id, {
        status: 'implementation',
        implementation_started_by: userId,
        implementation_started_at: new Date(),
      } as UpdateRequisitionInput, undefined, undefined, trx);

      await RequisitionModel.addAudit(id, 'IMPLEMENTATION_STARTED', userId, undefined, trx);
    });

    return RequisitionModel.findById(id);
  },

  async completeImplementation(id: string, userId: string, reason: string, files: string) {
    const existing = await RequisitionModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Requisition not found' };
    }

    if (existing.status !== 'implementation') {
      throw { status: 400, message: 'Can only mark complete for requisitions in implementation' };
    }

    await db.transaction(async (trx) => {
      await RequisitionModel.update(id, {
        status: 'completed',
        implementation_completed_by: userId,
        implementation_completed_at: new Date(),
        implementation_completion_reason: reason,
        implementation_completion_files: files,
      } as UpdateRequisitionInput, undefined, undefined, trx);

      await RequisitionModel.addAudit(id, 'IMPLEMENTATION_COMPLETED', userId, { reason }, trx);
    });

    return RequisitionModel.findById(id);
  },

  async financeAction(id: string, userId: string, action: 'submit_for_approval' | 'reject' | 'mark_complete', reason: string, files?: string) {
    const existing = await RequisitionModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Requisition not found' };
    }

    if (action === 'mark_complete') {
      if (existing.status !== 'implementation') {
        throw { status: 400, message: 'Can only mark complete for requisitions in implementation' };
      }

      await db.transaction(async (trx) => {
        await RequisitionModel.update(id, {
          status: 'completed',
          implementation_completed_by: userId,
          implementation_completed_at: new Date(),
          implementation_completion_reason: reason,
          implementation_completion_files: files || null,
        } as UpdateRequisitionInput, undefined, undefined, trx);

        await RequisitionModel.addAudit(id, 'IMPLEMENTATION_COMPLETED', userId, { reason }, trx);
      });

      return RequisitionModel.findById(id);
    }

    if (existing.status !== 'reviewed') {
      throw { status: 400, message: 'Can only process finance action for reviewed requisitions' };
    }

    if (action === 'submit_for_approval') {
      await db.transaction(async (trx) => {
        // Forward to admin for approval
        await RequisitionModel.update(id, {
          status: 'pending_approval',
          finance_action: action,
          finance_action_by: userId,
          finance_action_at: new Date(),
          finance_reason: reason,
        } as UpdateRequisitionInput, undefined, undefined, trx);

        await RequisitionModel.addAudit(id, 'FINANCE_SUBMITTED_FOR_APPROVAL', userId, { reason }, trx);
      });
    } else {
      await db.transaction(async (trx) => {
        // Finance rejection - returns to rejected for corrections
        await RequisitionModel.update(id, {
          status: 'rejected',
          finance_action: action,
          finance_action_by: userId,
          finance_action_at: new Date(),
          finance_reason: reason,
          // Clear review fields since initiator can now edit everything
          reviewed_by: undefined,
          reviewed_at: undefined,
          reviewed_reason: undefined,
          assigned_reviewer_id: undefined,
          assigned_reviewer_at: undefined,
          assigned_reviewer_by: undefined,
        } as UpdateRequisitionInput, undefined, undefined, trx);

        await RequisitionModel.addAudit(id, 'FINANCE_REJECTED_RETURNED', userId, {
          reason,
          returned_to_status: 'rejected',
          note: 'Full re-edit required - returned to initiator'
        }, trx);
      });
    }

    return RequisitionModel.findById(id);
  },
};
