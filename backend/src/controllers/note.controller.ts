import { Request, Response } from 'express';
import Joi from 'joi';
import { NoteService } from '../services/note.service.js';
import { ProjectService } from '../services/project.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const createSchema = Joi.object({
  note_type: Joi.string().valid('risk', 'challenge', 'observation', 'general').required(),
  content: Joi.string().required(),
});

const updateSchema = Joi.object({
  note_type: Joi.string().valid('risk', 'challenge', 'observation', 'general').optional(),
  content: Joi.string().optional(),
});

export const NoteController = {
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

    if (user.role === 'admin') {
      res.status(403).json({ error: 'Admins have read-only access to projects' });
      return;
    }

    const note = await NoteService.create({
      project_id: projectId,
      note_type: value.note_type,
      content: value.content,
      created_by: user.id,
    });
    res.status(201).json({ note });
  }),

  list: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const projectId = Array.isArray(req.params.projectId) ? req.params.projectId[0] : req.params.projectId;
    const notes = await NoteService.getByProjectId(projectId);
    res.json({ notes });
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

    const existing = await NoteService.getById(id);
    if (existing?.created_by !== user?.id) {
      res.status(403).json({ error: 'Only the author can update this note' });
      return;
    }

    const note = await NoteService.update(id, value, user.id);
    res.json({ note });
  }),

  delete: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const user = (req as any).user;

    if (user?.role === 'admin') {
      res.status(403).json({ error: 'Admins have read-only access to projects' });
      return;
    }

    const existing = await NoteService.getById(id);
    if (existing?.created_by !== user?.id) {
      res.status(403).json({ error: 'Only the author can delete this note' });
      return;
    }

    await NoteService.delete(id, user?.id);
    res.json({ message: 'Note deleted successfully' });
  }),
};
