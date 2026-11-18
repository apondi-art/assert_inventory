import { Router } from 'express';
import { StaffController } from '../controllers/staff.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/', authenticate, StaffController.getAll);
router.get('/my-departments', authenticate, StaffController.getMyDepartments);
router.get('/invitations', authenticate, authorize('admin', 'dept_head'), StaffController.getInvitations);
router.get('/department/:department_id', authenticate, StaffController.getByDepartment);
router.post('/invite', authenticate, authorize('admin', 'dept_head'), StaffController.invite);
router.put('/:id', authenticate, authorize('admin', 'dept_head'), StaffController.update);
router.patch('/:id/toggle-active', authenticate, authorize('admin'), StaffController.toggleActive);
router.post('/:id/transfer', authenticate, authorize('admin'), StaffController.transfer);
router.delete('/invitations/:id', authenticate, authorize('admin', 'dept_head'), StaffController.cancelInvitation);
router.delete('/:id', authenticate, authorize('admin', 'dept_head'), StaffController.remove);

export default router;
