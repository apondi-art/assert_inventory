import { Request, Response } from 'express';
import Joi from 'joi';
import { StaffService } from '../services/staff.service.js';
import { STAFF_ROLES } from '../models/Department.js';
import db from '../config/db.config.js';
import { NotificationService } from '../services/notification.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const inviteStaffSchema = Joi.object({
  email: Joi.string().email().required(),
  department_id: Joi.string().uuid().optional().allow(null, ''),
  position: Joi.string().valid('admin', 'dept_head', 'officer').required(),
  roles: Joi.array().items(Joi.string()).optional(),
}).custom((value, helpers) => {
  if (value.position === 'admin') {
    return value;
  }
  if (value.position === 'dept_head') {
    if (!value.department_id) {
      return helpers.message({ custom: 'Department is required when inviting a Department Head' });
    }
    return value;
  }
  return value;
});

const updateStaffSchema = Joi.object({
  is_head: Joi.boolean().optional(),
  roles: Joi.array().items(Joi.string()).optional(),
});

export const StaffController = {
  getByDepartment: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { department_id } = req.params;
    const deptId = Array.isArray(department_id) ? department_id[0] : department_id;
    const user = (req as any).user;

    const staff = await StaffService.findByDepartment(deptId, user);
    res.json({ staff });
  }),

  getMyDepartments: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = (req as any).user.id;
    const staff = await StaffService.findMyDepartments(userId);
    res.json({ staff });
  }),

  invite: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { error, value } = inviteStaffSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const invitation = await StaffService.invite(value);
    res.status(201).json({ message: 'Invitation sent successfully', invitation });
  }),

  update: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const staffId = Array.isArray(id) ? id[0] : id;
    
    const { error, value } = updateStaffSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const staff = await StaffService.update(staffId, value);
    res.json({ message: 'Staff updated successfully', staff });
    
    if (value.roles) {
      NotificationService.onStaffRolesUpdated(staffId, value.roles).catch(console.error);
    }
  }),

  remove: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const staffId = Array.isArray(id) ? id[0] : id;
    const deletedBy = (req as any).user?.id;

    // Get staff info before removal for notification
    const staffRow = await db('staff').where({ id: staffId }).first('user_id');

    await StaffService.remove(staffId, deletedBy);
    
    res.json({ message: 'Staff removed successfully' });
    
    if (staffRow?.user_id) {
      NotificationService.onStaffRemoved(staffRow.user_id).catch(console.error);
    }
  }),

  getAll: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const staff = await StaffService.findAll(user);
    res.json({ staff });
  }),

  getInvitations: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const invitations = await StaffService.findPendingInvitations(user);
    res.json({ invitations });
  }),

  cancelInvitation: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const invitationId = Array.isArray(id) ? id[0] : id;
    const user = (req as any).user;
    await StaffService.cancelInvitation(invitationId, user);
    res.json({ message: 'Invitation cancelled' });
  }),

  toggleActive: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params; // Note: this is userId, not staffId, based on service implementation
    const userId = Array.isArray(id) ? id[0] : id;
    const { is_active } = req.body;
    const performedBy = (req as any).user?.id;

    if (typeof is_active !== 'boolean') {
      res.status(400).json({ error: 'is_active must be a boolean' });
      return;
    }

    const user = await StaffService.toggleActive(userId, is_active, performedBy);
    res.json({ message: `User ${is_active ? 'activated' : 'deactivated'} successfully`, user });
  }),

  transfer: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const userId = Array.isArray(id) ? id[0] : id;
    const { target_department_id, new_roles } = req.body;
    const performedBy = (req as any).user?.id;

    if (!target_department_id) {
      res.status(400).json({ error: 'target_department_id is required' });
      return;
    }

    if (!new_roles || !Array.isArray(new_roles)) {
      res.status(400).json({ error: 'new_roles must be an array' });
      return;
    }

    const result = await StaffService.transfer(userId, target_department_id, new_roles, performedBy);
    res.json(result);
  }),
};
