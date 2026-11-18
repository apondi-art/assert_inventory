import { Router } from 'express';
import { DepartmentController } from '../controllers/department.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/', authenticate, DepartmentController.getAll);
router.get('/:id', authenticate, DepartmentController.getById);
router.post('/', authenticate, authorize('admin'), DepartmentController.create);
router.put('/:id', authenticate, authorize('admin'), DepartmentController.update);
router.delete('/:id', authenticate, authorize('admin'), DepartmentController.delete);

export default router;
