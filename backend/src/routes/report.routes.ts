import { Router } from 'express';
import { ReportController } from '../controllers/report.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router({ mergeParams: true });

router.post('/', authenticate, ReportController.create);
router.get('/', authenticate, ReportController.list);
router.get('/:id', authenticate, ReportController.getById);
router.put('/:id', authenticate, ReportController.update);
router.delete('/:id', authenticate, ReportController.delete);

export default router;
