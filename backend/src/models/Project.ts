import db from '../config/db.config.js';
import type { Knex } from 'knex';

export type ProjectStatus = 'planned' | 'in_progress' | 'delayed' | 'completed' | 'cancelled';

export type ProjectDocumentType = 'contract' | 'addendum' | 'lpo' | 'invoice' | 'report' | 'other';

export interface Project {
  id: string;
  project_number: string;
  requisition_id: string | null;
  title: string;
  objectives: string | null;
  description: string | null;
  supplier_name: string | null;
  supplier_contact: string | null;
  company_name: string | null;
  external_pm_name: string | null;
  external_pm_contact: string | null;
  budget: number | null;
  tender_reference: string | null;
  award_date: string | null;
  start_date: string;
  end_date: string;
  department_id: string;
  project_manager_id: string | null;
  project_manager_name: string;
  signed_by: string | null;
  status: ProjectStatus;
  progress_percent: number;
  risk_notes: string | null;
  completion_date: string | null;
  completed_by: string | null;
  closure_reason: string | null;
  // Cancellation approval fields (Issue #108)
  cancellation_requested_by?: string | null;
  cancellation_requested_at?: Date | null;
  cancellation_reason?: string | null;
  cancellation_approved_by?: string | null;
  cancellation_approved_at?: Date | null;
  cancellation_rejection_reason?: string | null;
  // Completion approval fields (Issue #109)
  completion_requested_by?: string | null;
  completion_requested_at?: Date | null;
  completion_notes?: string | null;
  completion_rejection_reason?: string | null;
  created_at: Date;
  updated_at: Date;
  // Joined fields
  department_name?: string;
  signed_by_name?: string;
  completed_by_name?: string;
  requisition_number?: string;
  cancellation_requested_by_name?: string;
  cancellation_approved_by_name?: string;
  completion_requested_by_name?: string;
}

export interface ProjectDocument {
  id: string;
  project_id: string;
  document_type: ProjectDocumentType;
  file_name: string;
  file_path: string;
  description: string | null;
  uploaded_by: string;
  uploaded_at: Date;
  uploaded_by_name?: string;
}

export interface CreateProjectInput {
  requisition_id: string;
  title: string;
  objectives?: string;
  description?: string;
  supplier_contact?: string;
  company_name?: string;
  external_pm_name?: string;
  external_pm_contact?: string;
  budget?: number;
  tender_reference?: string;
  award_date?: string;
  start_date: string;
  end_date: string;
  department_id: string;
  project_manager_id?: string | null;
  project_manager_name: string;
  signed_by?: string;
  status?: ProjectStatus;
}

export interface UpdateProjectInput {
  requisition_id?: string | null;
  title?: string;
  objectives?: string;
  description?: string;
  supplier_contact?: string | null;
  company_name?: string | null;
  external_pm_name?: string | null;
  external_pm_contact?: string | null;
  budget?: number | null;
  tender_reference?: string | null;
  award_date?: string | null;
  start_date?: string;
  end_date?: string;
  department_id?: string;
  project_manager_id?: string | null;
  project_manager_name?: string;
  signed_by?: string | null;
  status?: ProjectStatus;
  progress_percent?: number;
  risk_notes?: string | null;
  completion_date?: string | null;
  completed_by?: string | null;
  closure_reason?: string | null;
  // Cancellation approval fields
  cancellation_requested_by?: string | null;
  cancellation_requested_at?: Date | null;
  cancellation_reason?: string | null;
  cancellation_approved_by?: string | null;
  cancellation_approved_at?: Date | null;
  cancellation_rejection_reason?: string | null;
  // Completion approval fields (Issue #109)
  completion_requested_by?: string | null;
  completion_requested_at?: Date | null;
  completion_notes?: string | null;
  completion_rejection_reason?: string | null;
}

export const ProjectModel = {
  async findById(id: string, includeDeleted = false): Promise<Project | undefined> {
    let query = db('projects')
      .select(
        'projects.*',
        'departments.name as department_name',
        'signed.full_name as signed_by_name',
        'completer.full_name as completed_by_name',
        'requisitions.requisition_number',
        'completion_requester.full_name as completion_requested_by_name'
      )
      .leftJoin('departments', 'projects.department_id', 'departments.id')
      .leftJoin('users as signed', 'projects.signed_by', 'signed.id')
      .leftJoin('users as completer', 'projects.completed_by', 'completer.id')
      .leftJoin('requisitions', 'projects.requisition_id', 'requisitions.id')
      .leftJoin('users as completion_requester', 'projects.completion_requested_by', 'completion_requester.id')
      .where('projects.id', id);
    
    if (!includeDeleted) {
      query = query.whereNull('projects.deleted_at');
    }
    
    return query.first();
  },

  async findAll(filters?: { department_id?: string; status?: ProjectStatus; project_manager_name?: string; departmentIds?: string[]; userId?: string }, includeDeleted = false): Promise<Project[]> {
    let query = db('projects')
      .select(
        'projects.*',
        'departments.name as department_name',
        'requisitions.requisition_number'
      )
      .leftJoin('departments', 'projects.department_id', 'departments.id')
      .leftJoin('requisitions', 'projects.requisition_id', 'requisitions.id')
      .orderBy('projects.created_at', 'desc');

    if (!includeDeleted) {
      query = query.whereNull('projects.deleted_at');
    }

    if (filters?.department_id) {
      query = query.where('projects.department_id', filters.department_id);
    }
    if (filters?.status) {
      query = query.where('projects.status', filters.status);
    }
    if (filters?.project_manager_name) {
      query = query.where('projects.project_manager_name', filters.project_manager_name);
    }
    if (filters?.departmentIds?.length) {
      query = query.whereIn('projects.department_id', filters.departmentIds);
    }
    if (filters?.userId) {
      query = query.whereExists(
        db('project_members')
          .where('project_members.project_id', db.ref('projects.id'))
          .where('project_members.user_id', filters.userId)
      );
    }

    return query;
  },

  async findByRequisitionId(requisitionId: string, includeDeleted = false): Promise<Project | undefined> {
    let query = db('projects')
      .select(
        'projects.*',
        'departments.name as department_name'
      )
      .leftJoin('departments', 'projects.department_id', 'departments.id')
      .where('projects.requisition_id', requisitionId);
    
    if (!includeDeleted) {
      query = query.whereNull('projects.deleted_at');
    }
    
    return query.first();
  },

  async create(data: CreateProjectInput & { project_number: string }): Promise<Project> {
    const [project] = await db('projects')
      .insert({
        project_number: data.project_number,
        requisition_id: data.requisition_id,
        title: data.title,
        objectives: data.objectives || null,
        description: data.description || null,
        company_name: data.company_name || null,
        external_pm_name: data.external_pm_name || null,
        external_pm_contact: data.external_pm_contact || null,
        supplier_contact: data.supplier_contact || null,
        budget: data.budget || null,
        tender_reference: data.tender_reference || null,
        award_date: data.award_date || null,
        start_date: data.start_date,
        end_date: data.end_date,
        department_id: data.department_id,
        project_manager_id: data.project_manager_id || null,
        project_manager_name: data.project_manager_name,
        signed_by: data.signed_by || null,
        status: data.status || 'planned',
        progress_percent: 0,
      })
      .returning('*');
    
    // Add project manager as a member of the project
    if (project.project_manager_id) {
      await db('project_members')
        .insert({
          project_id: project.id,
          user_id: project.project_manager_id,
          role: 'manager',
        })
        .onConflict(['project_id', 'user_id'])
        .ignore();
    }
    
    return project;
  },

  async update(id: string, data: UpdateProjectInput): Promise<Project | undefined> {
    const [project] = await db('projects')
      .where({ id })
      .update({
        ...data,
        updated_at: db.fn.now(),
      })
      .returning('*');
    return project;
  },

  // NOTE: This delete method is for archival purposes only. 
  // Issue #108: Projects cannot be permanently deleted by users.
  // They are soft-deleted for archival and can be restored by admins.
  // Completed projects are automatically archived after 1 year.
  async delete(id: string, userId: string, reason?: string): Promise<void> {
    const existing = await db('projects').where({ id }).first();
    if (!existing) return;

    await db.transaction(async (trx) => {
      await trx('projects')
        .where({ id })
        .update({
          deleted_at: new Date(),
          deleted_by: userId,
        });

      // Cascade soft delete to documents
      await trx('project_documents')
        .where({ project_id: id })
        .whereNull('deleted_at')
        .update({ deleted_at: new Date() });

      // Cascade soft delete to milestones
      await trx('project_milestones')
        .where({ project_id: id })
        .whereNull('deleted_at')
        .update({ deleted_at: new Date(), deleted_by: userId });

      // Cascade soft delete to payments
      await trx('project_payments')
        .where({ project_id: id })
        .whereNull('deleted_at')
        .update({ deleted_at: new Date(), deleted_by: userId });

      await trx('deleted_items').insert({
        entity_type: 'project',
        entity_id: id,
        deleted_by: userId,
        original_data: JSON.stringify(existing),
        deletion_reason: reason || null,
        deleted_at: new Date(),
      });

      await trx('project_activity').insert({
        project_id: id,
        action: 'deleted',
        description: `Project "${existing.title}" (${existing.project_number}) deleted`,
        performed_by: userId,
        details: JSON.stringify({ reason: reason || 'Project deleted', original_number: existing.project_number }),
      });
    });
  },

  async restore(id: string, userId?: string): Promise<boolean> {
    let restored = 0;
    await db.transaction(async (trx) => {
      restored = await trx('projects')
        .where({ id })
        .update({
          deleted_at: null,
          deleted_by: null,
        });

      if (restored > 0) {
        // Restore documents
        await trx('project_documents')
          .where({ project_id: id })
          .whereNotNull('deleted_at')
          .update({ deleted_at: null });

        // Restore milestones
        await trx('project_milestones')
          .where({ project_id: id })
          .whereNotNull('deleted_at')
          .update({ deleted_at: null, deleted_by: null });

        // Restore payments
        await trx('project_payments')
          .where({ project_id: id })
          .whereNotNull('deleted_at')
          .update({ deleted_at: null, deleted_by: null });

        await trx('deleted_items')
          .where({ entity_type: 'project', entity_id: id })
          .delete();
          
        if (userId) {
          const project = await trx('projects').where({ id }).first();
          if (project) {
            await trx('project_activity').insert({
              project_id: id,
              action: 'restored',
              description: `Project "${project.title}" (${project.project_number}) restored`,
              performed_by: userId,
              details: JSON.stringify({ original_number: project.project_number }),
            });
          }
        }
      }
    });

    return restored > 0;
  },

  async findDeleted(): Promise<Project[]> {
    return db('projects')
      .select(
        'projects.*',
        'departments.name as department_name',
        'deleted_user.full_name as deleted_by_name'
      )
      .leftJoin('departments', 'projects.department_id', 'departments.id')
      .leftJoin('users as deleted_user', 'projects.deleted_by', 'deleted_user.id')
      .whereNotNull('projects.deleted_at')
      .orderBy('projects.deleted_at', 'desc');
  },

  async getNextProjectNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const result = await db('projects')
      .whereRaw("project_number LIKE ?", [`PROJ-${year}-%`])
      .count('* as count')
      .first();
    
    const count = parseInt((result as any).count || '0', 10) + 1;
    return `PROJ-${year}-${count.toString().padStart(4, '0')}`;
  },

  // Document methods
  async findDocumentsByProjectId(projectId: string, includeDeleted = false): Promise<ProjectDocument[]> {
    let query = db('project_documents')
      .select(
        'project_documents.*',
        'u.full_name as uploaded_by_name'
      )
      .leftJoin('users as u', 'project_documents.uploaded_by', 'u.id')
      .where('project_documents.project_id', projectId)
      .orderBy('project_documents.uploaded_at', 'desc');
    
    if (!includeDeleted) {
      query = query.whereNull('project_documents.deleted_at');
    }
    
    return query;
  },

  async addDocument(data: Omit<ProjectDocument, 'id' | 'uploaded_at' | 'uploaded_by_name'>): Promise<ProjectDocument> {
    const [doc] = await db('project_documents')
      .insert(data)
      .returning('*');
    return doc;
  },

  async deleteDocument(id: string, userId?: string): Promise<void> {
    const doc = await db('project_documents').where({ id }).first();
    if (!doc) return;

    if (userId) {
      await db('project_documents')
        .where({ id })
        .update({
          deleted_at: new Date(),
        });
      
      await db('project_activity').insert({
        project_id: doc.project_id,
        action: 'document_deleted',
        description: `Document "${doc.file_name}" was deleted`,
        performed_by: userId,
        details: JSON.stringify({ document_id: id, file_name: doc.file_name })
      });
    } else {
      await db('project_documents').where({ id }).delete();
    }
  },

  async restoreDocument(id: string, userId?: string): Promise<boolean> {
    const doc = await db('project_documents').where({ id }).first();
    if (!doc) return false;

    const restored = await db('project_documents')
      .where({ id })
      .update({
        deleted_at: null,
      });
      
    if (restored > 0 && userId) {
      await db('project_activity').insert({
        project_id: doc.project_id,
        action: 'document_restored',
        description: `Document "${doc.file_name}" was restored`,
        performed_by: userId,
        details: JSON.stringify({ document_id: id, file_name: doc.file_name })
      });
    }

    return restored > 0;
  },

  // Activity methods
  async findActivityByProjectId(projectId: string): Promise<ProjectActivity[]> {
    return db('project_activity')
      .select(
        'project_activity.*',
        'u.full_name as performed_by_name'
      )
      .leftJoin('users as u', 'project_activity.performed_by', 'u.id')
      .where('project_activity.project_id', projectId)
      .orderBy('project_activity.created_at', 'desc');
  },

  async logActivity(data: Partial<Omit<ProjectActivity, 'id' | 'created_at' | 'performed_by_name'>>, trx?: Knex.Transaction): Promise<ProjectActivity> {
    const qb = trx || db;
    const [activity] = await qb('project_activity')
      .insert({
        description: null,
        from_status: null,
        to_status: null,
        ...data
      })
      .returning('*');
    return activity;
  },
};

export interface ProjectActivity {
  id: string;
  project_id: string;
  action: string;
  from_status: string | null;
  to_status: string | null;
  description: string | null;
  performed_by: string;
  details: any;
  created_at: Date;
  performed_by_name?: string;
}
