import { Router } from 'express';
import { ComplaintController } from '../controllers/complaint.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { createUploader } from '../utils/uploader.js';

const router = Router();

router.post('/', authenticate, ComplaintController.create);
router.get('/', authenticate, ComplaintController.list);
router.get('/filter-counts', authenticate, ComplaintController.getFilterCounts);
router.get('/stats', authenticate, ComplaintController.getStats);
router.get('/deleted', authenticate, ComplaintController.getDeleted);
router.get('/:id', authenticate, ComplaintController.getById);
router.put('/:id', authenticate, ComplaintController.update);
router.patch('/:id/handling', authenticate, ComplaintController.updateHandlingInfo);
router.post('/:id/committee-members', authenticate, ComplaintController.addCommitteeMember);
router.put('/:id/committee-members/:memberIndex', authenticate, ComplaintController.updateCommitteeMember);
router.delete('/:id/committee-members/:memberIndex', authenticate, ComplaintController.removeCommitteeMember);
router.delete('/:id', authenticate, ComplaintController.delete);
router.post('/:id/restore', authenticate, ComplaintController.restore);

router.post('/:id/resolve', authenticate, ComplaintController.resolve);
router.post('/:id/close', authenticate, ComplaintController.close);

router.post('/:id/attachments', authenticate, createUploader('complaints'), ComplaintController.uploadAttachment);
router.delete('/:id/attachments/:attachmentId', authenticate, ComplaintController.deleteAttachment);

router.get('/categories/list', authenticate, ComplaintController.getCategories);
router.post('/categories', authenticate, ComplaintController.createCategory);
router.put('/categories/:id', authenticate, ComplaintController.updateCategory);
router.delete('/categories/:id', authenticate, ComplaintController.deleteCategory);

export default router;