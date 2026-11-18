import { Request, Response } from 'express';
import Joi from 'joi';
import { ProjectService } from '../services/project.service.js';
import { ProjectModel } from '../models/Project.js';
import db from '../config/db.config.js';
import { NotificationService } from '../services/notification.service.js';
import { asyncHandler, getStringParam } from '../utils/asyncHandler.js';
import { ProjectRequest } from '../middleware/projectPermissions.js';
import { joiPhoneValidator } from '../utils/phoneValidation.js';

const createProjectSchema = Joi.object({
  requisition_id: Joi.string().uuid().required(),
  title: Joi.string().required(),
  objectives: Joi.string().optional().allow('', null),
  description: Joi.string().optional().allow('', null),
  company_name: Joi.string().optional().allow('', null),
  supplier_contact: Joi.string().optional().allow('', null).custom(joiPhoneValidator),
  external_pm_name: Joi.string().optional().allow('', null),
  external_pm_contact: Joi.string().optional().allow('', null).custom(joiPhoneValidator),
  budget: Joi.number().positive().optional().allow(null),
  tender_reference: Joi.string().optional().allow('', null),
  award_date: Joi.date().optional().allow(null),
  start_date: Joi.date().required(),
  end_date: Joi.date().required(),
  department_id: Joi.string().uuid().required(),
  project_manager_id: Joi.string().uuid().required(),
  project_manager_name: Joi.string().required(),
  signed_by: Joi.string().uuid().optional().allow(null),
  status: Joi.string().valid('planned', 'in_progress', 'delayed', 'completed', 'cancelled').optional(),
});

const updateProjectSchema = Joi.object({
  requisition_id: Joi.string().uuid().optional().allow(null),
  title: Joi.string().optional(),
  objectives: Joi.string().optional().allow('', null),
  description: Joi.string().optional().allow('', null),
  company_name: Joi.string().optional().allow('', null),
  supplier_contact: Joi.string().optional().allow('', null).custom(joiPhoneValidator),
  external_pm_name: Joi.string().optional().allow('', null),
  external_pm_contact: Joi.string().optional().allow('', null).custom(joiPhoneValidator),
  budget: Joi.number().positive().optional().allow(null),
  tender_reference: Joi.string().optional().allow('', null),
  award_date: Joi.date().optional().allow(null),
  start_date: Joi.date().optional(),
  end_date: Joi.date().optional(),
  department_id: Joi.string().uuid().optional(),
  project_manager_id: Joi.string().uuid().optional().allow(null),
  project_manager_name: Joi.string().optional(),
  signed_by: Joi.string().uuid().optional().allow(null),
  status: Joi.string().valid('planned', 'in_progress', 'delayed', 'completed', 'cancelled').optional(),
  progress_percent: Joi.number().integer().min(0).max(100).optional(),
  risk_notes: Joi.string().optional().allow('', null),
});

const updateStatusSchema = Joi.object({
  status: Joi.string().valid('planned', 'in_progress', 'delayed', 'completed', 'cancelled').required(),
  reason: Joi.string().optional().allow('', null),
});

const addDocumentSchema = Joi.object({
  document_type: Joi.string().valid('contract', 'addendum', 'lpo', 'invoice', 'report', 'other').required(),
  file_name: Joi.string().required(),
  file_path: Joi.string().required(),
});

const formatDate = (date: any) => date ? new Date(date).toISOString().split('T')[0] : undefined;

export const ProjectController = {
  create: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { error, value } = createProjectSchema.validate(req.body);
    if (error) throw { status: 400, message: error.details[0].message };

    const userId = (req as any).user?.id;
    const staffRoles = (req as any).user?.staffRoles || [];
    
    if (!userId) throw { status: 401, message: 'Unauthorized' };

    // Check if user has IMPLEMENTATION_OFFICER role
    const hasImplementationOfficerRole = staffRoles.includes('IMPLEMENTATION_OFFICER');
    
    // Only implementation officers can create projects
    // Admin and dept_head are explicitly denied
    if (!hasImplementationOfficerRole) {
      throw { status: 403, message: 'Only implementation officers can create projects' };
    }

    const projectData = {
      ...value,
      award_date: formatDate(value.award_date),
      start_date: formatDate(value.start_date),
      end_date: formatDate(value.end_date),
    };

    const project = await ProjectService.create(projectData, userId);

    if (project) {
      // Get requisition data to notify the original submitter
      const requisition = await db('requisitions')
        .where({ id: value.requisition_id })
        .first('requested_by');

      // Notify dept head, PM, admins, and requisition submitter
      NotificationService.onProjectCreated({
        id: project.id,
        project_number: project.project_number,
        title: project.title,
        department_id: project.department_id,
        project_manager_id: project.project_manager_id,
      }, requisition).catch(console.error);
    }

    res.status(201).json({ project });
  }),

  list: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    if (!user) throw { status: 401, message: 'Unauthorized' };

    const { department_id, status, project_manager_name } = req.query;

    const staffRoles: string[] = user.staffRoles || [];
    const hasGlobalProjectAccess =
      user.role === 'admin' ||
      user.role === 'dept_head' ||
      staffRoles.includes('FINANCE_CONTROLLER');

    let userId: string | undefined;
    if (!hasGlobalProjectAccess) {
      // Regular users only see projects they are assigned to
      userId = user.id;
    }

    const projects = await ProjectService.list({
      department_id: department_id as string,
      status: status as any,
      project_manager_name: project_manager_name as string,
      userId,
    });

    res.json({ projects });
  }),

  getById: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const project = req.project!;
    const documents = await ProjectService.getDocuments(project.id);
    res.json({ project, documents });
  }),

  update: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const { error, value } = updateProjectSchema.validate(req.body);
    if (error) throw { status: 400, message: error.details[0].message };

    const project = req.project!;
    const lockedStatuses = ['completed', 'cancelled'];
    if (lockedStatuses.includes(project.status)) {
      throw { status: 403, message: 'This project is locked and cannot be edited' };
    }

    const projectData = {
      ...value,
      award_date: formatDate(value.award_date),
      start_date: value.start_date ? formatDate(value.start_date) : undefined,
      end_date: value.end_date ? formatDate(value.end_date) : undefined,
    };

    const updated = await ProjectService.update(project.id, projectData);
    res.json({ project: updated });
  }),

  updateStatus: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const { error, value } = updateStatusSchema.validate(req.body);
    if (error) throw { status: 400, message: error.details[0].message };

    const userId = (req as any).user?.id;
    const project = req.project!;

    const files = (req as any).files as any[];
    if (['cancelled'].includes(value.status) && (!files || files.length === 0)) {
      throw { status: 400, message: 'Supporting documents are required for cancellation or termination' };
    }

    const updated = await ProjectService.updateStatus(project.id, value.status, userId, value.reason);

    if (files?.length) {
      for (const file of files) {
        await ProjectService.addDocument(project.id, {
          document_type: 'other',
          file_name: file.originalname,
          file_path: `/uploads/projects/${project.id}/${file.filename}`,
          uploaded_by: userId,
          description: `Supporting document for project ${value.status}: ${value.reason || ''}`,
        });
      }
    }

    res.json({ project: updated });
    if (updated) NotificationService.onProjectStatusChanged(updated).catch(console.error);
  }),

  getActivity: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const activities = await ProjectService.getActivity(req.project!.id);
    res.json({ activities });
  }),

  getDocuments: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const documents = await ProjectService.getDocuments(req.project!.id);
    res.json({ documents });
  }),

  addDocument: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const { error, value } = addDocumentSchema.validate(req.body);
    if (error) throw { status: 400, message: error.details[0].message };

    const userId = (req as any).user.id;
    const document = await ProjectService.addDocument(req.project!.id, {
      ...value,
      uploaded_by: userId,
    });
    
    // Log document upload activity
    await ProjectModel.logActivity({
      project_id: req.project!.id,
      action: 'document_uploaded',
      performed_by: userId,
      details: {
        document_id: document.id,
        document_type: value.document_type,
        file_name: value.file_name,
        context: 'project'
      },
      description: null,
      from_status: null,
      to_status: null
    });
    
    res.status(201).json({ document });
  }),

  uploadDocument: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const file = (req as any).file;
    const { document_type, description } = req.body;
    if (!file) throw { status: 400, message: 'No file uploaded' };

    const userId = (req as any).user.id;
    const document = await ProjectService.addDocument(req.project!.id, {
      document_type: document_type || 'other',
      file_name: file.originalname,
      file_path: `/uploads/projects/${req.project!.id}/${file.filename}`,
      uploaded_by: userId,
      description: description || null,
    });
    
    // Log document upload activity
    await ProjectModel.logActivity({
      project_id: req.project!.id,
      action: 'document_uploaded',
      performed_by: userId,
      details: {
        document_id: document.id,
        document_type: document_type || 'other',
        file_name: file.originalname,
        context: 'project'
      },
      description: null,
      from_status: null,
      to_status: null
    });
    
    res.status(201).json({ document });
  }),

  deleteDocument: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const userId = (req as any).user.id;
    await ProjectService.deleteDocument(getStringParam(req.params.documentId), userId);
    
    // Log document deletion activity
    await ProjectModel.logActivity({
      project_id: req.project!.id,
      action: 'document_deleted',
      performed_by: userId,
      details: {
        document_id: getStringParam(req.params.documentId),
        context: 'project'
      },
      description: null,
      from_status: null,
      to_status: null
    });
    
    res.json({ message: 'Document deleted successfully' });
  }),

  restoreDocument: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const userId = (req as any).user.id;
    await ProjectService.restoreDocument(getStringParam(req.params.documentId), userId);
    
    // Log document restoration activity
    await ProjectModel.logActivity({
      project_id: req.project!.id,
      action: 'document_restored',
      performed_by: userId,
      details: {
        document_id: getStringParam(req.params.documentId),
        context: 'project'
      },
      description: null,
      from_status: null,
      to_status: null
    });
    
    res.json({ message: 'Document restored successfully' });
  }),

  // Completion approval workflow
  completeProject: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const { notes } = req.body;
    const userId = (req as any).user?.id;
    const project = await ProjectService.requestCompletion(req.project!.id, userId, notes);
    res.json({ project });
    if (project) {
      NotificationService.onProjectCompletionRequested({
        id: project.id,
        project_number: project.project_number,
        title: project.title,
        department_id: project.department_id,
        project_manager_id: project.project_manager_id,
        completion_notes: notes,
      }).catch(console.error);
    }
  }),

  approveCompletion: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const userId = (req as any).user?.id;
    const project = await ProjectService.approveCompletion(req.project!.id, userId);
    res.json({ project });
    if (project) {
      NotificationService.onProjectCompletionApproved({
        id: project.id,
        project_number: project.project_number,
        title: project.title,
        project_manager_id: project.project_manager_id,
      }).catch(console.error);
    }
  }),

  rejectCompletion: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const { reason } = req.body;
    if (!reason) {
      throw { status: 400, message: 'Rejection reason is required' };
    }
    const userId = (req as any).user?.id;
    const project = await ProjectService.rejectCompletion(req.project!.id, userId, reason);
    res.json({ project });
    if (project?.project_manager_id) {
      NotificationService.onProjectCompletionRejected({
        id: project.id,
        project_number: project.project_number,
        title: project.title,
        project_manager_id: project.project_manager_id,
      }, reason).catch(console.error);
    }
  }),

  getByRequisitionId: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const project = await ProjectService.getByRequisitionId(getStringParam(req.params.requisitionId));
    if (!project) throw { status: 404, message: 'Project not found for this requisition' };
    res.json({ project });
  }),
};

