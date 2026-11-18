import { Router } from 'express';
import { ProjectController } from '../controllers/project.controller.js';
import { ProjectArchiveController } from '../controllers/projectArchive.controller.js';
import { MilestoneController } from '../controllers/milestone.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { createUploader } from '../utils/uploader.js';
import { loadProject, requireProjectManager, requireProjectAccess, requireMilestoneAccess } from '../middleware/projectPermissions.js';

const router = Router();

router.post('/', authenticate, ProjectController.create);
router.get('/', authenticate, ProjectController.list);
router.get('/requisition/:requisitionId', authenticate, ProjectController.getByRequisitionId);

// Archive routes (admin only)
router.get('/archived', authenticate, authorize('admin'), ProjectArchiveController.listArchived);
router.post('/archive-old', authenticate, authorize('admin'), ProjectArchiveController.archiveOldProjects);
router.post('/archived/:id/restore', authenticate, authorize('admin'), ProjectArchiveController.restoreProject);

// Middleware-protected routes using :id or :projectId
router.get('/:id', authenticate, loadProject, requireProjectAccess, ProjectController.getById);
router.put('/:id', authenticate, loadProject, requireProjectManager, ProjectController.update);
router.put('/:id/status', authenticate, loadProject, requireProjectManager, createUploader('projects', 'files', true), ProjectController.updateStatus);
router.  get('/:id/activity', authenticate, loadProject, requireProjectAccess, ProjectController.getActivity);

// Completion approval workflow
router.post('/:id/complete', authenticate, loadProject, requireProjectManager, ProjectController.completeProject);
router.post('/:id/approve-completion', authenticate, loadProject, authorize('admin'), ProjectController.approveCompletion);
router.post('/:id/reject-completion', authenticate, loadProject, authorize('admin'), ProjectController.rejectCompletion);

// Document routes
router.get('/:id/documents', authenticate, loadProject, requireProjectAccess, ProjectController.getDocuments);
router.post('/:id/documents', authenticate, loadProject, requireProjectManager, createUploader('projects'), ProjectController.uploadDocument);
router.delete('/:id/documents/:documentId', authenticate, loadProject, requireProjectManager, ProjectController.deleteDocument);
router.post('/:id/documents/:documentId/restore', authenticate, authorize('admin'), ProjectController.restoreDocument);

// Milestone routes
router.get('/:projectId/milestones', authenticate, loadProject, requireProjectAccess, MilestoneController.list);
router.post('/:projectId/milestones', authenticate, loadProject, requireProjectManager, createUploader('projects', 'files', true), MilestoneController.create);
router.put('/:projectId/milestones/:milestoneId', authenticate, loadProject, requireProjectManager, MilestoneController.update);
router.post('/:projectId/milestones/:milestoneId/start', authenticate, loadProject, requireMilestoneAccess, createUploader('projects', 'files', true), MilestoneController.start);
router.post('/:projectId/milestones/:milestoneId/complete', authenticate, loadProject, requireMilestoneAccess, createUploader('projects', 'files', true), MilestoneController.complete);
router.delete('/:projectId/milestones/:milestoneId', authenticate, loadProject, requireProjectManager, MilestoneController.delete);

export default router;
