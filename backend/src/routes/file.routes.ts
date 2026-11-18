import { Router } from 'express';
import { FileController } from '../controllers/file.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/projects/:projectId/:filename', authenticate, FileController.serveProjectFile);
router.get('/projects/:projectId/milestones/:filename', authenticate, FileController.serveMilestoneFile);
router.get('/payments/:paymentId/:filename', authenticate, FileController.servePaymentFile);
router.get('/complaints/:complaintId/:filename', authenticate, FileController.serveComplaintFile);
router.get('/assets/:assetId/:filename', authenticate, FileController.serveAssetFile);

router.get('/projects/:projectId/:filename/download', authenticate, FileController.downloadProjectFile);
router.get('/assets/:assetId/:filename/download', authenticate, FileController.downloadAssetFile);

export default router;
