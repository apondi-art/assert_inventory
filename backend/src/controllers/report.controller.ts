import { Request, Response } from 'express';
import Joi from 'joi';
import { ReportService } from '../services/report.service.js';
import { ProjectService } from '../services/project.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const createSchema = Joi.object({
  implementation_id: Joi.string().uuid().optional().allow(null),
  report_type: Joi.string().valid('site_visit', 'progress', 'completion', 'other').required(),
  title: Joi.string().required(),
  content: Joi.string().required(),
  report_date: Joi.date().required(),
});

const updateSchema = Joi.object({
  implementation_id: Joi.string().uuid().optional().allow(null),
  report_type: Joi.string().valid('site_visit', 'progress', 'completion', 'other').optional(),
  title: Joi.string().optional(),
  content: Joi.string().optional(),
  report_date: Joi.date().optional(),
});

export const ReportController = {
  create: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { error, value } = createSchema.validate(req.body);
    if (error) {
      res.status(400).json({ error: error.details[0].message });
      return;
    }

    const user = (req as any).user;
    if (!user?.id) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const projectId = Array.isArray(req.params.projectId) ? req.params.projectId[0] : req.params.projectId;
    const project = await ProjectService.getById(projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const isAdmin = user.role === 'admin';
    if (isAdmin) {
      res.status(403).json({ error: 'Admins have read-only access to projects' });
      return;
    }

    const isProjectManager = project.project_manager_id === user.id;
    if (!isProjectManager && user.role !== 'dept_head') {
       res.status(403).json({ error: 'Not authorized to add reports to this project' });
       return;
    }

    const report = await ReportService.create({
      project_id: projectId,
      implementation_id: value.implementation_id,
      report_type: value.report_type,
      title: value.title,
      content: value.content,
      reporting_officer_id: user.id,
      report_date: new Date(value.report_date).toISOString().split('T')[0],
    });
    res.status(201).json({ report });
  }),

  list: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const projectId = Array.isArray(req.params.projectId) ? req.params.projectId[0] : req.params.projectId;
    const reports = await ReportService.getByProjectId(projectId);
    res.json({ reports });
  }),

  getById: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const report = await ReportService.getById(id);
    if (!report) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }
    res.json({ report });
  }),

  update: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { error, value } = updateSchema.validate(req.body);
    if (error) {
      res.status(400).json({ error: error.details[0].message });
      return;
    }

    const user = (req as any).user;
    if (user?.role === 'admin') {
      res.status(403).json({ error: 'Admins have read-only access to projects' });
      return;
    }

    const existing = await ReportService.getById(id);
    if (existing?.reporting_officer_id !== user?.id) {
      res.status(403).json({ error: 'Only the author can update this report' });
      return;
    }

    const updateData = {
      ...value,
      report_date: value.report_date ? new Date(value.report_date).toISOString().split('T')[0] : undefined,
    };
    const report = await ReportService.update(id, updateData);
    res.json({ report });
  }),

  delete: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const user = (req as any).user;
    
    if (user?.role === 'admin') {
      res.status(403).json({ error: 'Admins have read-only access to projects' });
      return;
    }

    const existing = await ReportService.getById(id);
    if (existing?.reporting_officer_id !== user?.id) {
      res.status(403).json({ error: 'Only the author can delete this report' });
      return;
    }

    await ReportService.delete(id);
    res.json({ message: 'Report deleted successfully' });
  }),
};
