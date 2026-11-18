import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { User } from '../models/User.js';
import { FileUtility } from '../utils/fileUtility.js';
import db from '../config/db.config.js';

interface AuthenticatedRequest extends Request {
  user?: User;
}

export const FileController = {
  serveProjectFile: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { projectId, filename } = req.params;
    const projIdStr = projectId as string;
    const filenameStr = filename as string;
    const user = req.user;

    if (!user) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    if (user.role !== 'admin') {
      const staffRows = await db('staff').where({ user_id: user.id }).select('department_id');
      const userDeptIds = staffRows.map((s: { department_id: string }) => s.department_id);

      const project = await db('projects').where({ id: projIdStr }).first('department_id');
      if (!project || !userDeptIds.includes(project.department_id)) {
        const err: any = new Error("Access denied to this project's files");
        err.status = 403;
        throw err;
      }
    }

    const filePath = FileUtility.getFilePath({
      entityType: 'projects',
      entityId: projIdStr,
      filename: filenameStr,
    });

    await FileUtility.viewFile(res, filePath, filenameStr);
  }),

  serveMilestoneFile: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { projectId, filename } = req.params;
    const projIdStr = projectId as string;
    const filenameStr = filename as string;
    const user = req.user;

    if (!user) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    if (user.role !== 'admin') {
      const staffRows = await db('staff').where({ user_id: user.id }).select('department_id');
      const userDeptIds = staffRows.map((s: { department_id: string }) => s.department_id);

      const project = await db('projects').where({ id: projIdStr }).first('department_id');
      if (!project || !userDeptIds.includes(project.department_id)) {
        const err: any = new Error("Access denied to this project's files");
        err.status = 403;
        throw err;
      }
    }

    const filePath = FileUtility.getFilePath({
      entityType: 'projects',
      entityId: projIdStr,
      filename: filenameStr,
      subfolder: 'milestones',
    });

    await FileUtility.viewFile(res, filePath, filenameStr);
  }),

  servePaymentFile: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { paymentId, filename } = req.params;
    const payIdStr = paymentId as string;
    const filenameStr = filename as string;
    const user = req.user;

    if (!user) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    const payment = await db('project_payments').where({ id: payIdStr }).first('project_id');
    if (!payment) {
      const err: any = new Error('Payment not found');
      err.status = 404;
      throw err;
    }

    if (user.role !== 'admin') {
      const staffRows = await db('staff').where({ user_id: user.id }).select('department_id');
      const userDeptIds = staffRows.map((s: { department_id: string }) => s.department_id);

      const project = await db('projects').where({ id: payment.project_id }).first('department_id');
      if (!project || !userDeptIds.includes(project.department_id)) {
        const err: any = new Error("Access denied to this payment's files");
        err.status = 403;
        throw err;
      }
    }

    const filePath = FileUtility.getFilePath({
      entityType: 'payments',
      entityId: payIdStr,
      filename: filenameStr,
    });

    await FileUtility.viewFile(res, filePath, filenameStr);
  }),

  serveComplaintFile: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { complaintId, filename } = req.params;
    const compIdStr = complaintId as string;
    const filenameStr = filename as string;
    const user = req.user;

    if (!user) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    const filePath = FileUtility.getFilePath({
      entityType: 'complaints',
      entityId: compIdStr,
      filename: filenameStr,
    });

    await FileUtility.viewFile(res, filePath, filenameStr);
  }),

  serveAssetFile: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { assetId, filename } = req.params;
    const assetIdStr = assetId as string;
    const filenameStr = filename as string;
    const user = req.user;

    if (!user) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    if (user.role !== 'admin') {
      const staffRows = await db('staff').where({ user_id: user.id }).select('department_id');
      const userDeptIds = staffRows.map((s: { department_id: string }) => s.department_id);

      const asset = await db('assets').where({ id: assetIdStr }).first('dept_id');
      if (!asset || !userDeptIds.includes(asset.dept_id)) {
        const err: any = new Error("Access denied to this asset's files");
        err.status = 403;
        throw err;
      }
    }

    const filePath = FileUtility.getFilePath({
      entityType: 'assets',
      entityId: assetIdStr,
      filename: filenameStr,
    });

    await FileUtility.viewFile(res, filePath, filenameStr);
  }),

  downloadProjectFile: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { projectId, filename } = req.params;
    const projIdStr = projectId as string;
    const filenameStr = filename as string;
    const user = req.user;

    if (!user) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    if (user.role !== 'admin') {
      const staffRows = await db('staff').where({ user_id: user.id }).select('department_id');
      const userDeptIds = staffRows.map((s: { department_id: string }) => s.department_id);

      const project = await db('projects').where({ id: projIdStr }).first('department_id');
      if (!project || !userDeptIds.includes(project.department_id)) {
        const err: any = new Error("Access denied to this project's files");
        err.status = 403;
        throw err;
      }
    }

    const filePath = FileUtility.getFilePath({
      entityType: 'projects',
      entityId: projIdStr,
      filename: filenameStr,
    });

    await FileUtility.downloadFile(res, filePath, filenameStr);
  }),

  downloadAssetFile: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { assetId, filename } = req.params;
    const assetIdStr = assetId as string;
    const filenameStr = filename as string;
    const user = req.user;

    if (!user) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    if (user.role !== 'admin') {
      const staffRows = await db('staff').where({ user_id: user.id }).select('department_id');
      const userDeptIds = staffRows.map((s: { department_id: string }) => s.department_id);

      const asset = await db('assets').where({ id: assetIdStr }).first('dept_id');
      if (!asset || !userDeptIds.includes(asset.dept_id)) {
        const err: any = new Error("Access denied to this asset's files");
        err.status = 403;
        throw err;
      }
    }

    const filePath = FileUtility.getFilePath({
      entityType: 'assets',
      entityId: assetIdStr,
      filename: filenameStr,
    });

    await FileUtility.downloadFile(res, filePath, filenameStr);
  }),
};
