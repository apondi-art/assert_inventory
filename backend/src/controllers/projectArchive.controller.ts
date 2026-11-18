import { Request, Response } from 'express';
import { ProjectArchiveService } from '../services/projectArchive.service.js';
import { asyncHandler, getStringParam } from '../utils/asyncHandler.js';

export const ProjectArchiveController = {
  listArchived: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const archives = await ProjectArchiveService.listArchivedProjects();
    res.json({ archives });
  }),

  archiveOldProjects: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = (req as any).user?.id;
    const count = await ProjectArchiveService.archiveOldProjects(userId);
    res.json({ 
      message: `Successfully archived ${count} projects`,
      archived_count: count 
    });
  }),

  restoreProject: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const id = getStringParam(req.params.id);
    await ProjectArchiveService.restoreProject(id);
    res.json({ message: 'Project restored successfully' });
  })
};
