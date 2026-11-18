import { Request, Response } from 'express';
import Joi from 'joi';
import { RequisitionService } from '../services/requisition.service.js';
import db from '../config/db.config.js';
import { NotificationService } from '../services/notification.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const createRequisitionSchema = Joi.object({
  department_id: Joi.string().uuid().required(),
  item_description: Joi.string().required(),
  quantity: Joi.number().integer().positive().required(),
  unit: Joi.string().required(),
  estimated_budget: Joi.number().positive().required(),
  justification: Joi.string().required(),
});

const updateRequisitionSchema = Joi.object({
  department_id: Joi.string().uuid().optional(),
  item_description: Joi.string().optional(),
  quantity: Joi.number().integer().positive().optional(),
  unit: Joi.string().optional(),
  estimated_budget: Joi.number().positive().optional(),
  justification: Joi.string().optional(),
  edit_reason: Joi.string().optional(),
});

const reviewSchema = Joi.object({
  reason: Joi.string().required(),
});

const approveSchema = Joi.object({
  reason: Joi.string().required(),
});

const rejectSchema = Joi.object({
  reason: Joi.string().required(),
});

const submitSchema = Joi.object({
  // No fields required for submit
});

const financeActionSchema = Joi.object({
  action: Joi.string().valid('submit_for_approval', 'reject', 'mark_complete').required(),
  reason: Joi.string().required(),
  files: Joi.string().optional().allow(null, ''),
});

const assignReviewerSchema = Joi.object({
  officer_id: Joi.string().uuid().required(),
});

export const RequisitionController = {
  create: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { error, value } = createRequisitionSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const userId = (req as any).user?.id;
    const userRole = (req as any).user?.role;
    const staffRoles = (req as any).user?.staffRoles || [];
    
    if (!userId) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    // Check if user has INITIATOR role or is admin
    // Dept heads can only view and delete, not create
    const canCreate = userRole === 'admin' || 
                      staffRoles.includes('INITIATOR');
    
    if (!canCreate) {
      const err: any = new Error('Only initiators or admins can create requisitions');
      err.status = 403;
      throw err;
    }

    const requisition = await RequisitionService.create(value, userId);
    res.status(201).json({ requisition });
    if (requisition) NotificationService.onRequisitionSubmitted(requisition).catch(console.error);
  }),

  list: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    if (!user) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    const isAdmin = user.role === 'admin';
    const status = req.query.status as string;

    const staffRows = await db('staff').where({ user_id: user.id }).select('department_id', 'roles');
    const departmentIds = staffRows.map((s: { department_id: string }) => s.department_id);
    
    // Extract staff roles from all staff records
    const staffRoles: string[] = [];
    for (const row of staffRows) {
      if (row.roles) {
        const roles = typeof row.roles === 'string' ? JSON.parse(row.roles) : row.roles;
        staffRoles.push(...roles);
      }
    }

    const requisitions = await RequisitionService.list(
      { status },
      { id: user.id, role: user.role, staffRoles: [...new Set(staffRoles)] },
      isAdmin,
      departmentIds
    );

    res.json({ requisitions });
  }),

  getById: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    const requisition = await RequisitionService.getById(id);

    if (!requisition) {
      const err: any = new Error('Requisition not found');
      err.status = 404;
      throw err;
    }

    res.json({ requisition });
  }),

  update: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    const { error, value } = updateRequisitionSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const userId = (req as any).user?.id;
    const userRole = (req as any).user?.role;
    if (!userId) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    // Dept heads can only view and delete, not edit
    if (userRole === 'dept_head') {
      const err: any = new Error('Department heads cannot edit requisitions');
      err.status = 403;
      throw err;
    }

    const requisition = await RequisitionService.update(id, value, userId, value.edit_reason, userRole);
    res.json({ requisition });
  }),

  getAuditTrail: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    const audit = await RequisitionService.getAuditTrail(id);
    res.json({ audit });
  }),

  assignReviewer: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { error, value } = assignReviewerSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const userId = (req as any).user?.id;
    const userRole = (req as any).user?.role;
    
    if (!userId) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    // Only dept_head can assign reviewers
    if (userRole !== 'dept_head' && userRole !== 'admin') {
      const err: any = new Error('Only department heads can assign reviewers');
      err.status = 403;
      throw err;
    }

    const requisition = await RequisitionService.assignReviewer(
      req.params.id as string,
      value.officer_id,
      userId
    );
    
    res.json({ requisition });
    
    // Send notification to assigned reviewer
    if (requisition) {
      NotificationService.onRequisitionAssignedToReview(requisition, value.officer_id).catch(console.error);
    }
  }),

  submit: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { error } = submitSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const userId = (req as any).user?.id;
    if (!userId) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    const requisition = await RequisitionService.submit(req.params.id as string, userId);
    res.json({ requisition });
    if (requisition) NotificationService.onRequisitionSubmitted(requisition).catch(console.error);
  }),

  review: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { error, value } = reviewSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const userId = (req as any).user?.id;
    if (!userId) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    const requisition = await RequisitionService.review(req.params.id as string, userId, value.reason);
    res.json({ requisition });
    if (requisition) NotificationService.onRequisitionReviewed(requisition).catch(console.error);
  }),

  rejectReview: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { error, value } = reviewSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const userId = (req as any).user?.id;
    if (!userId) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    const requisition = await RequisitionService.rejectReview(req.params.id as string, userId, value.reason);
    res.json({ requisition });
    if (requisition) NotificationService.onRequisitionRejected(requisition).catch(console.error);
  }),

  approve: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { error, value } = approveSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const userId = (req as any).user?.id;
    if (!userId) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    const requisition = await RequisitionService.approve(req.params.id as string, userId, value.reason);
    res.json({ requisition });
    if (requisition) NotificationService.onRequisitionApproved(requisition).catch(console.error);
  }),

  reject: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { error, value } = rejectSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const userId = (req as any).user?.id;
    if (!userId) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    const requisition = await RequisitionService.reject(req.params.id as string, userId, value.reason);
    res.json({ requisition });
    if (requisition) NotificationService.onRequisitionRejected(requisition).catch(console.error);
  }),

  startImplementation: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = (req as any).user?.id;
    if (!userId) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    const requisition = await RequisitionService.startImplementation(req.params.id as string, userId);
    res.json({ requisition });
  }),

  financeAction: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { error, value } = financeActionSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const userId = (req as any).user?.id;
    if (!userId) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    const requisition = await RequisitionService.financeAction(
      req.params.id as string,
      userId,
      value.action,
      value.reason,
      value.files
    );
    res.json({ requisition });
    if (requisition) NotificationService.onFinanceAction(requisition).catch(console.error);
  }),
};
