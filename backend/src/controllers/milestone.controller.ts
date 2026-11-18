import { Request, Response } from 'express';
import { MilestoneModel, Milestone, MilestoneDocument, MilestoneActivity } from '../models/Milestone.js'; // Import Milestone, MilestoneDocument, MilestoneActivity interfaces
import { ProjectModel } from '../models/Project.js';
import { NotificationService } from '../services/notification.service.js';
import { asyncHandler, getStringParam } from '../utils/asyncHandler.js';
import { User } from '../models/User.js';

// Extend Request to include user and files
interface AuthenticatedRequest extends Request {
  user?: User;
  project?: { id: string; status: string; }; // Assuming ProjectRequest extends Request with a project object
}

// Define an enriched milestone interface for the list method
interface EnrichedMilestone extends Milestone {
  documents: MilestoneDocument[];
  activity: MilestoneActivity[];
}

async function syncProjectProgress(projectId: string) {
  const { total, completed } = await MilestoneModel.countByProjectId(projectId);
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  const project = await ProjectModel.findById(projectId);
  if (!project) return;

  const updates: Record<string, unknown> = { progress_percent: pct };

  // Auto-start: first milestone work begun, project still planned
  if (project.status === 'planned' && pct > 0) {
    updates.status = 'in_progress';
  }

  await ProjectModel.update(projectId, updates);
}

export const MilestoneController = {
  list: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const milestones: Milestone[] = await MilestoneModel.findByProjectId(req.project!.id);
    const enriched: EnrichedMilestone[] = await Promise.all( // Type 'enriched' with EnrichedMilestone[]
      milestones.map(async (m: Milestone) => ({
        ...m,
        documents: await MilestoneModel.getDocuments(m.id),
        activity: await MilestoneModel.getActivity(m.id),
      }))
    );
    res.json({ milestones: enriched });
  }),

  create: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const project = req.project!;
    const userId = req.user!.id;
    const { title, description, due_date, assigned_to } = req.body;

    if (!title?.trim()) throw { status: 400, message: 'Title is required' };

    if (['completed', 'cancelled'].includes(project.status)) {
      throw { status: 403, message: 'Cannot add milestones to a locked project' };
    }

    const milestone = await MilestoneModel.create(project.id, { title, description, due_date, assigned_to }, userId);

    const files = req.files as any[] | undefined;
    if (files?.length) {
      for (const file of files) {
        await MilestoneModel.addDocument({
          milestone_id: milestone.id,
          stage: 'creation',
          file_name: file.originalname,
          file_path: file.path,
          uploaded_by: userId,
        });
      }
    }

    await MilestoneModel.logActivity({ milestone_id: milestone.id, action: 'created', performed_by: userId });
    if (assigned_to) {
      await MilestoneModel.logActivity({ milestone_id: milestone.id, action: 'assigned', performed_by: userId, notes: `Assigned to officer` });
    }

    await syncProjectProgress(project.id);
    const newMilestone = await MilestoneModel.findById(milestone.id);
    if (!newMilestone) { // Handle case where milestone is not found after creation
      throw { status: 500, message: 'Milestone not found after creation' };
    }
    res.status(201).json({ milestone: newMilestone });
    
    if (assigned_to) {
      NotificationService.onMilestoneAssigned({ title, assigned_to, project_id: project.id }).catch(console.error);
    }
  }),

  update: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const milestoneId = getStringParam(req.params.milestoneId);
    const userId = req.user!.id;
    const { title, description, due_date, assigned_to } = req.body;

    const milestone = await MilestoneModel.findById(milestoneId);
    if (!milestone || milestone.project_id !== req.project!.id) {
      throw { status: 404, message: 'Milestone not found' };
    }

    if (milestone.status === 'completed') {
      throw { status: 403, message: 'Cannot edit a completed milestone' };
    }

    const updateData: Record<string, unknown> = {};
    if (title !== undefined) updateData.title = title;
    if (description !== undefined) updateData.description = description || null;
    if (due_date !== undefined) updateData.due_date = due_date || null;
    if (assigned_to !== undefined) updateData.assigned_to = assigned_to || null;

    await MilestoneModel.update(milestoneId, updateData);
    await MilestoneModel.logActivity({ milestone_id: milestoneId, action: 'updated', performed_by: userId });

    res.json({ milestone: await MilestoneModel.findById(milestoneId) });
  }),

  start: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const milestoneId = getStringParam(req.params.milestoneId);
    const userId = req.user!.id;
    const { notes } = req.body;

    const milestone = await MilestoneModel.findById(milestoneId);
    if (!milestone || milestone.project_id !== req.project!.id) {
      throw { status: 404, message: 'Milestone not found' };
    }
    if (milestone.status !== 'pending') {
      throw { status: 400, message: 'Milestone is not in pending status' };
    }

    await MilestoneModel.update(milestoneId, {
      status: 'in_progress',
      started_by: userId,
      started_at: new Date().toISOString(),
    });

    const files = req.files as any[] | undefined;
    if (files?.length) {
      for (const file of files) {
        await MilestoneModel.addDocument({
          milestone_id: milestoneId,
          stage: 'start',
          file_name: file.originalname,
          file_path: file.path,
          uploaded_by: userId,
        });
      }
    }

    await MilestoneModel.logActivity({ milestone_id: milestoneId, action: 'started', performed_by: userId, notes });
    await syncProjectProgress(req.project!.id);

    res.json({ milestone: await MilestoneModel.findById(milestoneId) });
  }),

  complete: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const milestoneId = getStringParam(req.params.milestoneId);
    const userId = req.user!.id;
    const { notes } = req.body;

    const milestone = await MilestoneModel.findById(milestoneId);
    if (!milestone || milestone.project_id !== req.project!.id) {
      throw { status: 404, message: 'Milestone not found' };
    }
    if (milestone.status !== 'in_progress') {
      throw { status: 400, message: 'Milestone must be in progress to complete' };
    }

    await MilestoneModel.update(milestoneId, {
      status: 'completed',
      completed_by: userId,
      completed_at: new Date().toISOString(),
    });

    const files = req.files as any[] | undefined;
    if (files?.length) {
      for (const file of files) {
        await MilestoneModel.addDocument({
          milestone_id: milestoneId,
          stage: 'completion',
          file_name: file.originalname,
          file_path: file.path,
          uploaded_by: userId,
        });
      }
    }

    await MilestoneModel.logActivity({ milestone_id: milestoneId, action: 'completed', performed_by: userId, notes });
    await syncProjectProgress(req.project!.id);

    res.json({ milestone: await MilestoneModel.findById(milestoneId) });
    NotificationService.onMilestoneCompleted({ title: milestone.title, project_id: req.project!.id }).catch(console.error);
  }),

  delete: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const milestoneId = getStringParam(req.params.milestoneId);
    const milestone = await MilestoneModel.findById(milestoneId);
    if (!milestone || milestone.project_id !== req.project!.id) {
      throw { status: 404, message: 'Milestone not found' };
    }

    await MilestoneModel.delete(milestoneId);
    await syncProjectProgress(req.project!.id);
    res.json({ message: 'Milestone deleted' });
  }),
};
