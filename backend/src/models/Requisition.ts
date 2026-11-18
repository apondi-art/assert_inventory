import db from '../config/db.config.js';
import type { Knex } from 'knex';

export type RequisitionStatus = 'initiated' | 'submitted' | 'reviewed' | 'pending_approval' | 'rejected' | 'awarded' | 'implementation' | 'completed';

export interface Requisition {
  id: string;
  requisition_number: string;
  department_id: string;
  item_description: string;
  quantity: number;
  unit: string;
  estimated_budget: number;
  justification: string;
  requested_by: string;
  approved_by?: string;
  approved_at?: Date;
  rejected_by?: string;
  rejected_at?: Date;
  rejection_reason?: string;
  status: RequisitionStatus;
  created_at: Date;
  updated_at: Date;
  // Review fields
  reviewed_by?: string;
  reviewed_at?: Date;
  reviewed_reason?: string;
  // Assigned reviewer (dept head assigns an officer)
  assigned_reviewer_id?: string;
  assigned_reviewer_at?: Date;
  assigned_reviewer_by?: string;
  // Implementation fields
  implementation_started_by?: string;
  implementation_started_at?: Date;
  implementation_completed_by?: string;
  implementation_completed_at?: Date;
  implementation_completion_reason?: string;
  implementation_completion_files?: string;
  // Finance fields
  finance_action?: 'submit_for_approval' | 'reject';
  finance_action_by?: string;
  finance_action_at?: Date;
  finance_reason?: string;
  // Joined fields
  department_name?: string;
  requested_by_name?: string;
  approved_by_name?: string;
  rejected_by_name?: string;
  reviewed_by_name?: string;
  assigned_reviewer_name?: string;
  implementation_started_by_name?: string;
  finance_action_by_name?: string;
}

export interface CreateRequisitionInput {
  requisition_number: string;
  department_id: string;
  item_description: string;
  quantity: number;
  unit: string;
  estimated_budget: number;
  justification: string;
  requested_by: string;
}

export interface UpdateRequisitionInput {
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
  rejection_reason?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: Date;
  reviewed_reason?: string | null;
  assigned_reviewer_id?: string | null;
  assigned_reviewer_at?: Date;
  assigned_reviewer_by?: string | null;
  finance_action?: 'submit_for_approval' | 'reject' | null;
  finance_action_by?: string | null;
  finance_action_at?: Date;
  finance_reason?: string | null;
  implementation_started_by?: string;
  implementation_started_at?: Date;
  implementation_completed_by?: string;
  implementation_completed_at?: Date;
  implementation_completion_reason?: string;
  implementation_completion_files?: string;
}

export const RequisitionModel = {
  async findById(id: string, includeDeleted = false): Promise<Requisition | undefined> {
    let query = db('requisitions')
      .select(
        'requisitions.*',
        'departments.name as department_name',
        'requested_user.full_name as requested_by_name',
        'approved_user.full_name as approved_by_name',
        'rejected_user.full_name as rejected_by_name',
        'reviewed_user.full_name as reviewed_by_name',
        'assigned_reviewer_user.full_name as assigned_reviewer_name',
        'implementation_user.full_name as implementation_started_by_name',
        'finance_user.full_name as finance_action_by_name'
      )
      .leftJoin('departments', 'requisitions.department_id', 'departments.id')
      .leftJoin('users as requested_user', 'requisitions.requested_by', 'requested_user.id')
      .leftJoin('users as approved_user', 'requisitions.approved_by', 'approved_user.id')
      .leftJoin('users as rejected_user', 'requisitions.rejected_by', 'rejected_user.id')
      .leftJoin('users as reviewed_user', 'requisitions.reviewed_by', 'reviewed_user.id')
      .leftJoin('users as assigned_reviewer_user', 'requisitions.assigned_reviewer_id', 'assigned_reviewer_user.id')
      .leftJoin('users as implementation_user', 'requisitions.implementation_started_by', 'implementation_user.id')
      .leftJoin('users as finance_user', 'requisitions.finance_action_by', 'finance_user.id')
      .where('requisitions.id', id);

    if (!includeDeleted) {
      query = query.whereNull('requisitions.deleted_at');
    }

    return query.first();
  },

  async findByRequisitionNumber(requisitionNumber: string): Promise<Requisition | undefined> {
    return db('requisitions').where({ requisition_number: requisitionNumber }).first();
  },

  async create(input: CreateRequisitionInput): Promise<Requisition> {
    const [requisition] = await db('requisitions')
      .insert({
        requisition_number: input.requisition_number,
        department_id: input.department_id,
        item_description: input.item_description,
        quantity: input.quantity,
        unit: input.unit,
        estimated_budget: input.estimated_budget,
        justification: input.justification,
        requested_by: input.requested_by,
        status: 'initiated',
      })
      .returning('*');

    return requisition;
  },

  async update(id: string, updates: UpdateRequisitionInput, performedBy?: string, editReason?: string, trx?: Knex.Transaction): Promise<Requisition | undefined> {
    const qb = trx || db;
    // Get current state before update for audit logging
    const current = performedBy ? await this.findById(id) : undefined;

    const updateData: Record<string, any> = {
      ...updates,
      updated_at: db.fn.now(),
    };

    const [requisition] = await qb('requisitions')
      .where({ id })
      .update(updateData)
      .returning('*');

    // Log edit if performedBy is provided
    if (performedBy && current) {
      const changes = this.getChanges(current, updates);
      await this.addAudit(id, 'EDITED', performedBy, {
        reason: editReason || 'Requisition edited',
        changes: changes,
        previous_values: {
          item_description: current.item_description,
          quantity: current.quantity,
          unit: current.unit,
          estimated_budget: current.estimated_budget,
          justification: current.justification,
        }
      }, trx);
    }

    return requisition;
  },

  getChanges(original: Requisition, updates: UpdateRequisitionInput): string[] {
    const changes: string[] = [];

    if (updates.item_description && updates.item_description !== original.item_description)
      changes.push(`Item description changed from "${original.item_description}" to "${updates.item_description}"`);

    if (updates.quantity && updates.quantity !== original.quantity)
      changes.push(`Quantity changed from ${original.quantity} to ${updates.quantity}`);

    if (updates.unit && updates.unit !== original.unit)
      changes.push(`Unit changed from "${original.unit}" to "${updates.unit}"`);

    if (updates.estimated_budget && updates.estimated_budget !== original.estimated_budget)
      changes.push(`Budget changed from ${original.estimated_budget} to ${updates.estimated_budget}`);

    if (updates.justification && updates.justification !== original.justification)
      changes.push(`Justification updated`);

    return changes;
  },

  async delete(id: string, userId: string, reason?: string): Promise<boolean> {
    const existing = await db('requisitions').where({ id }).first();
    if (!existing) return false;

    await db.transaction(async (trx) => {
      await trx('requisitions')
        .where({ id })
        .update({
          deleted_at: new Date(),
          deleted_by: userId,
        });

      await trx('deleted_items').insert({
        entity_type: 'requisition',
        entity_id: id,
        deleted_by: userId,
        original_data: JSON.stringify(existing),
        deletion_reason: reason || null,
        deleted_at: new Date(),
      });

      await trx('requisition_audit').insert({
        requisition_id: id,
        action: 'deleted',
        performed_by: userId,
        details: JSON.stringify({ reason: reason || 'Requisition deleted', original_number: existing.requisition_number }),
      });
    });

    return true;
  },

  async restore(id: string): Promise<boolean> {
    const restored = await db('requisitions')
      .where({ id })
      .update({
        deleted_at: null,
        deleted_by: null,
      });

    if (restored > 0) {
      await db('deleted_items')
        .where({ entity_type: 'requisition', entity_id: id })
        .delete();
    }

    return restored > 0;
  },

  async findDeleted(): Promise<Requisition[]> {
    return db('requisitions')
      .select(
        'requisitions.*',
        'departments.name as department_name',
        'requested_user.full_name as requested_by_name',
        'deleted_user.full_name as deleted_by_name'
      )
      .leftJoin('departments', 'requisitions.department_id', 'departments.id')
      .leftJoin('users as requested_user', 'requisitions.requested_by', 'requested_user.id')
      .leftJoin('users as deleted_user', 'requisitions.deleted_by', 'deleted_user.id')
      .whereNotNull('requisitions.deleted_at')
      .orderBy('requisitions.deleted_at', 'desc');
  },

  async findAll(status?: string, includeDeleted = false): Promise<Requisition[]> {
    const query = db('requisitions')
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
      .orderBy('requisitions.created_at', 'desc');
    
    if (!includeDeleted) {
      query.whereNull('requisitions.deleted_at');
    }
    if (status) query.where('requisitions.status', status);
    return query;
  },

  async findByDepartments(departmentIds: string[], status?: string, includeDeleted = false): Promise<Requisition[]> {
    const query = db('requisitions')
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
      .whereIn('requisitions.department_id', departmentIds)
      .orderBy('requisitions.created_at', 'desc');
    
    if (!includeDeleted) {
      query.whereNull('requisitions.deleted_at');
    }
    if (status) query.where('requisitions.status', status);
    return query;
  },

  async findByDepartment(departmentId: string, includeDeleted = false): Promise<Requisition[]> {
    return this.findByDepartments([departmentId], undefined, includeDeleted);
  },

  async findByUser(userId: string, includeDeleted = false): Promise<Requisition[]> {
    const query = db('requisitions')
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
      .where('requisitions.requested_by', userId)
      .orderBy('requisitions.created_at', 'desc');
    
    if (!includeDeleted) {
      query.whereNull('requisitions.deleted_at');
    }
    return query;
  },

  async getNextRequisitionNumber(date: Date, trx?: Knex.Transaction): Promise<string> {
    const qb = trx || db;
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    const prefix = `REQ-${year}-${month}-${day}-`;

    const lastRequisition = await qb<{ requisition_number: string }>('requisitions')
      .where('requisition_number', 'like', `${prefix}%`)
      .orderBy('requisition_number', 'desc')
      .first();

    let nextNumber = 1;
    if (lastRequisition) {
      const lastNumber = parseInt(lastRequisition.requisition_number.replace(prefix, ''), 10);
      nextNumber = lastNumber + 1;
    }

    return `${prefix}${nextNumber.toString().padStart(3, '0')}`;
  },

  async addAudit(requisitionId: string, action: string, performedBy: string, details?: Record<string, any>, trx?: Knex.Transaction): Promise<void> {
    const qb = trx || db;
    await qb('requisition_audit').insert({
      requisition_id: requisitionId,
      action,
      performed_by: performedBy,
      details: details ? JSON.stringify(details) : null,
    });
  },

  async getAuditTrail(requisitionId: string): Promise<any[]> {
    return db('requisition_audit')
      .select(
        'requisition_audit.*',
        'user.full_name as performed_by_name'
      )
      .leftJoin('users as user', 'requisition_audit.performed_by', 'user.id')
      .where('requisition_audit.requisition_id', requisitionId)
      .orderBy('requisition_audit.performed_at', 'asc');
  },
};
