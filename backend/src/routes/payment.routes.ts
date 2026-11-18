import { Router } from 'express';
import { PaymentController } from '../controllers/payment.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { createUploader } from '../utils/uploader.js';
import { loadProject, requireProjectAccess } from '../middleware/projectPermissions.js';

const router = Router({ mergeParams: true });

router.post('/', authenticate, loadProject, requireProjectAccess, PaymentController.create);
router.get('/', authenticate, loadProject, requireProjectAccess, PaymentController.list);
router.get('/:id', authenticate, loadProject, requireProjectAccess, PaymentController.getById);
router.put('/:id', authenticate, loadProject, requireProjectAccess, PaymentController.update);
router.post('/:id/confirm', authenticate, loadProject, PaymentController.confirm);
router.post('/:id/approve', authenticate, loadProject, PaymentController.adminApprove);
router.post('/:id/request-paid', authenticate, loadProject, createUploader('payments'), PaymentController.requestPaid);
router.post('/:id/mark-paid', authenticate, loadProject, PaymentController.adminMarkPaid);
router.post('/:id/cancel', authenticate, loadProject, PaymentController.cancel);
router.delete('/:id', authenticate, loadProject, requireProjectAccess, PaymentController.delete);

// Payment document routes
router.post('/:id/documents', authenticate, loadProject, createUploader('payments'), PaymentController.uploadDocument);
router.get('/:id/documents', authenticate, loadProject, requireProjectAccess, PaymentController.getDocuments);
router.delete('/:id/documents/:docId', authenticate, loadProject, requireProjectAccess, PaymentController.deleteDocument);

export default router;
