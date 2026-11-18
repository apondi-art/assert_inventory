import { Request, Response } from 'express';
import { NotificationModel } from '../models/Notification.js';
import { asyncHandler, getStringParam } from '../utils/asyncHandler.js';

export const NotificationController = {
  list: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = (req as any).user.id;
    const notifications = await NotificationModel.findByUserId(userId);
    res.json({ notifications });
  }),

  countUnread: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = (req as any).user.id;
    const count = await NotificationModel.countUnread(userId);
    res.json({ count });
  }),

  markAsRead: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const id = getStringParam(req.params.id);
    const userId = (req as any).user.id;
    await NotificationModel.markAsRead(id, userId);
    res.json({ message: 'Notification marked as read' });
  }),

  markAllAsRead: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = (req as any).user.id;
    await NotificationModel.markAllAsRead(userId);
    res.json({ message: 'All notifications marked as read' });
  }),
};


