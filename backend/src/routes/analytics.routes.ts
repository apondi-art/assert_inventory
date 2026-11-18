import { Router } from 'express';
import { AnalyticsController } from '../controllers/analytics.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/overview', authenticate, authorize('admin', 'dept_head'), AnalyticsController.getOverview);
router.get('/projects', authenticate, authorize('admin', 'dept_head'), AnalyticsController.getProjects);
router.get('/requisitions', authenticate, authorize('admin', 'dept_head'), AnalyticsController.getRequisitions);
router.get('/payments', authenticate, authorize('admin', 'dept_head'), AnalyticsController.getPayments);
router.get('/complaints', authenticate, authorize('admin', 'dept_head'), AnalyticsController.getComplaints);
router.get('/assets',    authenticate, authorize('admin', 'dept_head'), AnalyticsController.getAssets);

export default router;
