import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth.middleware.js';
import { ProjectService } from '../services/project.service.js';
import { Project } from '../models/Project.js';
import { MilestoneModel } from '../models/Milestone.js';
import { getStringParam } from '../utils/asyncHandler.js';
import db from '../config/db.config.js';

export interface ProjectRequest extends AuthRequest {
  project?: Project;
}

/**
 * Middleware to load a project and attach it to the request object.
 * Checks params.id or params.projectId.
 */
export const loadProject = async (
  req: ProjectRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const projectId = getStringParam(req.params.projectId || req.params.id);
    
    if (!projectId) {
      res.status(400).json({ error: 'Project ID is required' });
      return;
    }

    const project = await ProjectService.getById(projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    req.project = project;
    next();
  } catch (error) {
    console.error('Error loading project:', error);
    res.status(500).json({ error: 'Internal server error while loading project' });
  }
};

/**
 * Middleware to ensure the user is the Project Manager of the loaded project.
 * Admins are restricted to read-only access.
 */
export const requireProjectManager = (
  req: ProjectRequest,
  res: Response,
  next: NextFunction
): void => {
  const user = req.user;
  const project = req.project;

  if (!user || !project) {
    res.status(401).json({ error: 'Unauthorized or project not loaded' });
    return;
  }

  if (user.role === 'admin') {
    res.status(403).json({ error: 'Admins have read-only access to projects' });
    return;
  }

  if (project.project_manager_id !== user.id) {
    res.status(403).json({ error: 'Only the project manager can perform this action' });
    return;
  }

  next();
};

/**
 * Middleware to ensure the user has access to the project.
 * Allows Admins, Dept Heads, the Project Manager, or assigned project members.
 */
export const requireProjectAccess = async (
  req: ProjectRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const user = req.user;
  const project = req.project;

  if (!user || !project) {
    res.status(401).json({ error: 'Unauthorized or project not loaded' });
    return;
  }

  if (user.role === 'admin' || user.role === 'dept_head') {
    next();
    return;
  }

  const staffRoles: string[] = user.staffRoles || [];
  if (staffRoles.includes('FINANCE_CONTROLLER')) {
    next();
    return;
  }

  if (project.project_manager_id === user.id) {
    next();
    return;
  }

  // Check if user is a project member
  const member = await db('project_members')
    .where({ project_id: project.id, user_id: user.id })
    .first();

  if (member) {
    next();
    return;
  }

  res.status(403).json({ error: 'Access denied' });
};

/**
 * Middleware for milestone-specific access.
 * Allows the assigned officer or the Project Manager to perform actions.
 */
export const requireMilestoneAccess = async (
  req: ProjectRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const milestoneId = getStringParam(req.params.milestoneId);
    const user = req.user;
    const project = req.project;

    if (!user || !project || !milestoneId) {
      res.status(401).json({ error: 'Unauthorized, project not loaded, or milestone ID missing' });
      return;
    }

    if (user.role === 'admin') {
      res.status(403).json({ error: 'Admins have read-only access to projects' });
      return;
    }

    const milestone = await MilestoneModel.findById(milestoneId);
    if (!milestone) {
      res.status(404).json({ error: 'Milestone not found' });
      return;
    }

    const isProjectManager = project.project_manager_id === user.id;
    const isAssigned = milestone.assigned_to === user.id;

    if (!isProjectManager && !isAssigned) {
      res.status(403).json({ error: 'Only the assigned officer or project manager can perform this action' });
      return;
    }

    next();
  } catch (error) {
    console.error('Error checking milestone access:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

