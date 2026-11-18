import { Request, Response } from 'express';
import Joi from 'joi';
import { DepartmentService } from '../services/department.service.js';
import { STAFF_ROLES } from '../models/Department.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const createDepartmentSchema = Joi.object({
  name: Joi.string().min(2).max(255).required(),
  description: Joi.string().max(1000).optional(),
  head_user_id: Joi.string().uuid().optional(),
  available_roles: Joi.array().items(Joi.string().valid(...STAFF_ROLES)).min(1).required(),
});

const updateDepartmentSchema = Joi.object({
  name: Joi.string().min(2).max(255).optional(),
  description: Joi.string().max(1000).optional(),
  head_user_id: Joi.string().uuid().allow(null).optional(),
  available_roles: Joi.array().items(Joi.string().valid(...STAFF_ROLES)).min(1).optional(),
});

export const DepartmentController = {
  getAll: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const departments = await DepartmentService.findAll();
    res.json({ departments });
  }),

  getById: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const departmentId = Array.isArray(id) ? id[0] : id;
    
    const department = await DepartmentService.findById(departmentId);
    if (!department) {
      const error: any = new Error('Department not found');
      error.status = 404;
      throw error;
    }

    res.json({ department });
  }),

  create: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { error, value } = createDepartmentSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const department = await DepartmentService.create(value);
    res.status(201).json({ message: 'Department created successfully', department });
  }),

  update: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const departmentId = Array.isArray(id) ? id[0] : id;
    
    const { error, value } = updateDepartmentSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const department = await DepartmentService.update(departmentId, value);
    res.json({ message: 'Department updated successfully', department });
  }),

  delete: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const departmentId = Array.isArray(id) ? id[0] : id;

    await DepartmentService.delete(departmentId);
    res.json({ message: 'Department deleted successfully' });
  }),
};
