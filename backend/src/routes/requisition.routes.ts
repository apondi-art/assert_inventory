import { Router } from 'express';
import { RequisitionController } from '../controllers/requisition.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.post('/', authenticate, RequisitionController.create);
router.get('/', authenticate, RequisitionController.list);
router.get('/:id', authenticate, RequisitionController.getById);
router.get('/:id/audit', authenticate, RequisitionController.getAuditTrail);
router.put('/:id', authenticate, RequisitionController.update);

// Action routes
router.post('/:id/assign-reviewer', authenticate, RequisitionController.assignReviewer);
router.post('/:id/submit', authenticate, RequisitionController.submit);
router.post('/:id/review', authenticate, RequisitionController.review);
router.post('/:id/reject-review', authenticate, RequisitionController.rejectReview);
router.post('/:id/approve', authenticate, RequisitionController.approve);
router.post('/:id/reject', authenticate, RequisitionController.reject);
router.post('/:id/implementation', authenticate, RequisitionController.startImplementation);
router.post('/:id/finance-action', authenticate, RequisitionController.financeAction);

export default router;
