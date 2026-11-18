import { Response } from 'express';
import Joi from 'joi';
import { PaymentService } from '../services/payment.service.js';
import { PaymentModel } from '../models/Payment.js';
import { NotificationService } from '../services/notification.service.js';
import { asyncHandler, getStringParam } from '../utils/asyncHandler.js';
import { ProjectRequest } from '../middleware/projectPermissions.js';
import { AuthRequest } from '../middleware/auth.middleware.js';

const createSchema = Joi.object({
  payment_type: Joi.string().valid('milestone', 'final', 'advance').required(),
  description: Joi.string().optional().allow('', null),
  amount: Joi.number().positive().required(),
  authorized_by: Joi.string().uuid().optional().allow(null),
  payment_date: Joi.date().optional().allow(null),
  payment_method: Joi.string().valid('bank_transfer', 'cheque', 'mpesa', 'cash').optional().allow(null),
  milestone_id: Joi.string().uuid().optional().allow(null),
});

const updateSchema = Joi.object({
  payment_type: Joi.string().valid('milestone', 'final', 'advance').optional(),
  description: Joi.string().optional().allow('', null),
  amount: Joi.number().positive().optional(),
  authorized_by: Joi.string().uuid().optional().allow(null),
  payment_date: Joi.date().optional().allow(null),
  payment_method: Joi.string().valid('bank_transfer', 'cheque', 'mpesa', 'cash').optional().allow(null),
  milestone_id: Joi.string().uuid().optional().allow(null),
});

const paySchema = Joi.object({
  payment_date: Joi.date().required(),
  payment_method: Joi.string().valid('bank_transfer', 'cheque', 'mpesa', 'cash').required(),
  notes: Joi.string().optional().allow('', null),
});

const formatDate = (date: any) => date ? new Date(date).toISOString().split('T')[0] : undefined;

export const PaymentController = {
  create: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const { error, value } = createSchema.validate(req.body);
    if (error) throw { status: 400, message: error.details[0].message };

    const user = (req as any).user;
    const project = req.project!;

    const isFC = user.staffRoles?.includes('FINANCE_CONTROLLER');
    if (!isFC) throw { status: 403, message: 'Only Finance Controllers can create payments' };

    const payment = await PaymentService.create({
      project_id: project.id,
      ...value,
      recorded_by: user.id,
      payment_date: formatDate(value.payment_date),
    });
    res.status(201).json({ payment });
    if (payment) NotificationService.onPaymentRecorded(payment).catch(console.error);
  }),

  pendingActions: asyncHandler(async (req: AuthRequest, res: Response): Promise<void> => {
    const user = req.user!;
    const staffRoles: string[] = user.staffRoles || [];
    const payments = await PaymentModel.findPendingActions(user.id, user.role, staffRoles);
    res.json({ payments });
  }),

  list: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const payments = await PaymentService.getByProjectId(req.project!.id);
    res.json({ payments });
  }),

  getById: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const payment = await PaymentService.getById(getStringParam(req.params.id));
    if (!payment) throw { status: 404, message: 'Payment not found' };

    const documents = await PaymentService.getDocuments(payment.id);
    res.json({ payment, documents });
  }),

  update: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const { error, value } = updateSchema.validate(req.body);
    if (error) throw { status: 400, message: error.details[0].message };

    const payment = await PaymentService.getById(getStringParam(req.params.id));
    if (!payment) throw { status: 404, message: 'Payment not found' };

    const user = (req as any).user;
    const updated = await PaymentService.update(payment.id, {
      ...value,
      payment_date: formatDate(value.payment_date),
    }, user.id);
    res.json({ payment: updated });
  }),

  confirm: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const payment = await PaymentService.getById(getStringParam(req.params.id));
    if (!payment) throw { status: 404, message: 'Payment not found' };

    const user = (req as any).user;
    const project = req.project!;
    const isPM = project.project_manager_id === user.id;
    if (!isPM) throw { status: 403, message: 'Only the project manager can confirm payments' };

    const { notes } = req.body;
    if (!notes?.trim()) throw { status: 400, message: 'A confirmation note is required' };

    const updated = await PaymentService.confirm(payment.id, user.id, notes.trim());
    res.json({ payment: updated });
  }),

  adminApprove: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const payment = await PaymentService.getById(getStringParam(req.params.id));
    if (!payment) throw { status: 404, message: 'Payment not found' };

    const user = (req as any).user;
    if (user.role !== 'admin') throw { status: 403, message: 'Only admins can approve payments' };

    const { notes } = req.body;
    if (!notes?.trim()) throw { status: 400, message: 'An approval note is required' };

    const updated = await PaymentService.adminApprove(payment.id, user.id, notes.trim());
    res.json({ payment: updated });
  }),

  requestPaid: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const { error, value } = paySchema.validate(req.body);
    if (error) throw { status: 400, message: error.details[0].message };

    const payment = await PaymentService.getById(getStringParam(req.params.id));
    if (!payment) throw { status: 404, message: 'Payment not found' };

    const user = (req as any).user;
    const isFC = user.staffRoles?.includes('FINANCE_CONTROLLER');
    if (!isFC) throw { status: 403, message: 'Only Finance Controllers can submit payment requests' };

    const updated = await PaymentService.requestPaid(payment.id, user.id, {
      payment_date: formatDate(value.payment_date)!,
      payment_method: value.payment_method,
    });
    res.json({ payment: updated });
  }),

  adminMarkPaid: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const { error, value } = paySchema.validate(req.body);
    if (error) throw { status: 400, message: error.details[0].message };

    const payment = await PaymentService.getById(getStringParam(req.params.id));
    if (!payment) throw { status: 404, message: 'Payment not found' };

    const user = (req as any).user;
    if (user.role !== 'admin') throw { status: 403, message: 'Only admins can mark payments as paid' };

    if (!value.notes?.trim()) throw { status: 400, message: 'A note is required when marking a payment as paid' };

    const updated = await PaymentService.adminMarkPaid(payment.id, user.id, {
      payment_date: formatDate(value.payment_date)!,
      payment_method: value.payment_method,
      notes: value.notes.trim(),
    });
    res.json({ payment: updated });
    if (updated) NotificationService.onPaymentPaid(updated).catch(console.error);
  }),

  cancel: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const payment = await PaymentService.getById(getStringParam(req.params.id));
    if (!payment) throw { status: 404, message: 'Payment not found' };

    const user = (req as any).user;
    const project = req.project!;
    const isPM = project.project_manager_id === user.id;
    if (!isPM && user.role !== 'admin') {
      throw { status: 403, message: 'Only the project manager or admin can cancel payments' };
    }

    const cancelled = await PaymentService.cancel(payment.id, user.id);
    res.json({ payment: cancelled });
    if (cancelled) NotificationService.onPaymentCancelled(cancelled).catch(console.error);
  }),

  delete: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const payment = await PaymentService.getById(getStringParam(req.params.id));
    if (!payment) throw { status: 404, message: 'Payment not found' };

    const user = (req as any).user;
    await PaymentService.delete(payment.id, user.id);
    res.json({ message: 'Payment deleted successfully' });
  }),

  uploadDocument: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const file = (req as any).file;
    if (!file) throw { status: 400, message: 'No file uploaded' };

    const payment = await PaymentService.getById(getStringParam(req.params.id));
    if (!payment) throw { status: 404, message: 'Payment not found' };

    const user = (req as any).user;
    const document = await PaymentService.addDocument(payment.id, {
      document_type: req.body.document_type || 'other',
      file_name: file.originalname,
      file_path: `/uploads/payments/${payment.id}/${file.filename}`,
      uploaded_by: user.id,
    });
    res.status(201).json({ document });
  }),

  getDocuments: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    const documents = await PaymentService.getDocuments(getStringParam(req.params.id));
    res.json({ documents });
  }),

  deleteDocument: asyncHandler(async (req: ProjectRequest, res: Response): Promise<void> => {
    await PaymentService.deleteDocument(getStringParam(req.params.docId));
    res.json({ message: 'Document deleted successfully' });
  }),
};
