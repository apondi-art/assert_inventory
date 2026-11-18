import { ProjectModel, CreateProjectInput, ProjectStatus, UpdateProjectInput } from '../models/Project.js';
import { RequisitionModel } from '../models/Requisition.js';

export interface CreateProjectDTO {
  requisition_id: string;
  title: string;
  objectives?: string;
  description?: string;
  company_name?: string;
  supplier_contact?: string;
  external_pm_name?: string;
  external_pm_contact?: string;
  budget?: number;
  tender_reference?: string;
  award_date?: string;
  start_date: string;
  end_date: string;
  department_id: string;
  project_manager_id?: string;
  project_manager_name: string;
  signed_by?: string;
  status?: ProjectStatus;
}

export interface UpdateProjectDTO {
  requisition_id?: string | null;
  title?: string;
  objectives?: string;
  description?: string;
  company_name?: string | null;
  supplier_contact?: string | null;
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
}

export interface ListProjectsQuery {
  department_id?: string;
  status?: ProjectStatus;
  project_manager_name?: string;
  departmentIds?: string[];
  userId?: string;
}

const VALID_STATUS_TRANSITIONS: Record<ProjectStatus, ProjectStatus[]> = {
  planned: ['in_progress', 'cancelled'],
  in_progress: ['delayed', 'completed'],
  delayed: ['in_progress', 'completed'],
  completed: [],
  cancelled: [],
};

export const ProjectService = {
  async create(input: CreateProjectDTO, _userId: string): Promise<ReturnType<typeof ProjectModel.findById>> {
    const projectNumber = await ProjectModel.getNextProjectNumber();

    const createInput: CreateProjectInput & { project_number: string } = {
      project_number: projectNumber,
      requisition_id: input.requisition_id,
      title: input.title,
      objectives: input.objectives,
      description: input.description,
      company_name: input.company_name,
      supplier_contact: input.supplier_contact,
      external_pm_name: input.external_pm_name,
      external_pm_contact: input.external_pm_contact,
      budget: input.budget,
      tender_reference: input.tender_reference,
      award_date: input.award_date,
      start_date: input.start_date,
      end_date: input.end_date,
      department_id: input.department_id,
      project_manager_id: input.project_manager_id || null,
      project_manager_name: input.project_manager_name,
      signed_by: input.signed_by,
      status: input.status || 'planned',
    };

    const project = await ProjectModel.create(createInput);
    
    if (input.requisition_id) {
      console.log(`[ProjectService] Updating requisition ${input.requisition_id} to implementation status`);
      const updatedReq = await RequisitionModel.update(input.requisition_id, {
        status: 'implementation',
        implementation_started_by: _userId,
        implementation_started_at: new Date(),
      });

      if (updatedReq) {
        console.log(`[ProjectService] Successfully updated requisition status to: ${updatedReq.status}`);
        await RequisitionModel.addAudit(input.requisition_id, 'IMPLEMENTATION_STARTED', _userId, { project_id: project.id });
      } else {
        console.error(`[ProjectService] Failed to update requisition ${input.requisition_id}. Requisition may not exist.`);
      }
    }

    return ProjectModel.findById(project.id);
  },

  async getById(id: string) {
    return ProjectModel.findById(id);
  },

  async list(query: ListProjectsQuery) {
    return ProjectModel.findAll({
      department_id: query.department_id,
      status: query.status,
      project_manager_name: query.project_manager_name,
      departmentIds: query.departmentIds,
      userId: query.userId,
    });
  },

  async getByRequisitionId(requisitionId: string) {
    return ProjectModel.findByRequisitionId(requisitionId);
  },

  async update(id: string, input: UpdateProjectDTO) {
    const existing = await ProjectModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Project not found' };
    }

    const updateInput: UpdateProjectInput = {
      requisition_id: input.requisition_id,
      title: input.title,
      objectives: input.objectives,
      description: input.description,
      company_name: input.company_name,
      supplier_contact: input.supplier_contact,
      external_pm_name: input.external_pm_name,
      external_pm_contact: input.external_pm_contact,
      budget: input.budget,
      tender_reference: input.tender_reference,
      award_date: input.award_date,
      start_date: input.start_date,
      end_date: input.end_date,
      department_id: input.department_id,
      project_manager_name: input.project_manager_name,
      signed_by: input.signed_by,
      status: input.status,
      progress_percent: input.progress_percent,
      risk_notes: input.risk_notes,
    };

    await ProjectModel.update(id, updateInput);
    return ProjectModel.findById(id!);
  },

  async updateStatus(id: string, newStatus: ProjectStatus, userId: string, closureReason?: string) {
    const existing = await ProjectModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Project not found' };
    }

    const fromStatus = existing.status;
    const allowedTransitions = VALID_STATUS_TRANSITIONS[fromStatus];
    if (!allowedTransitions.includes(newStatus)) {
      throw {
        status: 400,
        message: `Cannot transition from ${fromStatus} to ${newStatus}. Allowed transitions: ${allowedTransitions.join(', ')}`
      };
    }

    const progressPercent = newStatus === 'completed' ? 100 : 
                          newStatus === 'in_progress' && existing.progress_percent === 0 ? 10 :
                          existing.progress_percent;

    const updateData: UpdateProjectInput = {
      status: newStatus,
      progress_percent: progressPercent,
    };

    if (newStatus === 'cancelled' && closureReason) {
      updateData.closure_reason = closureReason;
    }

    await ProjectModel.update(id, updateData);
    
    await ProjectModel.logActivity({
      project_id: id,
      action: 'status_change',
      from_status: fromStatus,
      to_status: newStatus,
      description: closureReason || `Status changed from ${fromStatus} to ${newStatus}`,
      performed_by: userId,
      details: { closure_reason: closureReason }
    });

    return ProjectModel.findById(id!);
  },

  async completeProject(id: string, userId: string) {
    const existing = await ProjectModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Project not found' };
    }

    const fromStatus = existing.status;
    if (fromStatus !== 'in_progress' && fromStatus !== 'delayed') {
      throw { status: 400, message: `Cannot complete a project with status '${fromStatus}'. Must be in_progress or delayed.` };
    }

    await ProjectModel.update(id, {
      status: 'completed',
      progress_percent: 100,
      completion_date: new Date().toISOString().split('T')[0],
      completed_by: userId,
    });

    await ProjectModel.logActivity({
      project_id: id,
      action: 'status_change',
      from_status: fromStatus,
      to_status: 'completed',
      description: 'Project marked as completed',
      performed_by: userId,
      details: { completion_date: new Date().toISOString() }
    });

    return ProjectModel.findById(id);
  },

  // Completion approval workflow
  async requestCompletion(id: string, userId: string, notes?: string) {
    const existing = await ProjectModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Project not found' };
    }

    if (existing.project_manager_id !== userId) {
      throw { status: 403, message: 'Only the project manager can request completion' };
    }

    if (!['in_progress', 'delayed'].includes(existing.status)) {
      throw { status: 400, message: `Cannot request completion for a project with status '${existing.status}'` };
    }

    if (existing.completion_requested_by) {
      throw { status: 400, message: 'A completion request is already pending for this project' };
    }

    await ProjectModel.update(id, {
      completion_requested_by: userId,
      completion_requested_at: new Date(),
      completion_notes: notes || null,
      completion_rejection_reason: null,
    });

    await ProjectModel.logActivity({
      project_id: id,
      action: 'completion_requested',
      performed_by: userId,
      description: notes ? `Completion requested: ${notes}` : 'Completion requested',
      details: { completion_notes: notes },
    });

    return ProjectModel.findById(id);
  },

  async approveCompletion(id: string, adminId: string) {
    const existing = await ProjectModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Project not found' };
    }

    if (!existing.completion_requested_by) {
      throw { status: 400, message: 'No completion request pending for this project' };
    }

    const fromStatus = existing.status;

    await ProjectModel.update(id, {
      status: 'completed',
      progress_percent: 100,
      completion_date: new Date().toISOString().split('T')[0],
      completed_by: adminId,
      completion_requested_by: null,
      completion_requested_at: null,
    });

    await ProjectModel.logActivity({
      project_id: id,
      action: 'completion_approved',
      from_status: fromStatus,
      to_status: 'completed',
      performed_by: adminId,
      description: 'Completion approved by admin',
      details: {
        completion_notes: existing.completion_notes,
        requested_by: existing.completion_requested_by,
      },
    });

    return ProjectModel.findById(id);
  },

  async rejectCompletion(id: string, adminId: string, reason: string) {
    const existing = await ProjectModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Project not found' };
    }

    if (!existing.completion_requested_by) {
      throw { status: 400, message: 'No completion request pending for this project' };
    }

    await ProjectModel.update(id, {
      completion_rejection_reason: reason,
      completion_requested_by: null,
      completion_requested_at: null,
    });

    await ProjectModel.logActivity({
      project_id: id,
      action: 'completion_rejected',
      performed_by: adminId,
      description: `Completion rejected: ${reason}`,
      details: { rejection_reason: reason },
    });

    return ProjectModel.findById(id);
  },

  // DELETION DISABLED: Projects cannot be deleted, only completed and archived after 3 years
  // async delete(id: string, userId?: string, reason?: string) {
  //   const existing = await ProjectModel.findById(id);
  //   if (!existing) {
  //     throw { status: 404, message: 'Project not found' };
  //   }
  //   // Completed projects cannot be deleted - they will be archived automatically after 3 years
  //   if (existing.status === 'completed') {
  //     throw { 
  //       status: 400, 
  //       message: 'Completed projects cannot be deleted. They will be archived automatically after 3 years.' 
  //     };
  //   }
  //   await ProjectModel.delete(id, userId || '', reason);
  // },

  async getActivity(projectId: string) {
    return ProjectModel.findActivityByProjectId(projectId);
  },

  // Document methods
  async getDocuments(projectId: string) {
    return ProjectModel.findDocumentsByProjectId(projectId);
  },

  async addDocument(projectId: string, data: {
    document_type: string;
    file_name: string;
    file_path: string;
    uploaded_by: string;
    description?: string;
  }) {
    const project = await ProjectModel.findById(projectId);
    if (!project) {
      throw { status: 404, message: 'Project not found' };
    }
    return ProjectModel.addDocument({
      project_id: projectId,
      document_type: data.document_type as any,
      file_name: data.file_name,
      file_path: data.file_path,
      uploaded_by: data.uploaded_by,
      description: data.description ?? null,
    });
  },

  async deleteDocument(documentId: string, userId?: string) {
    await ProjectModel.deleteDocument(documentId, userId);
  },

  async restoreDocument(documentId: string, userId?: string) {
    await ProjectModel.restoreDocument(documentId, userId);
  },
};