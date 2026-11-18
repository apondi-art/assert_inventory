import { Router } from 'express';
import { Request, Response } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { UserModel } from '../models/User.js';

const router = Router();

// GET /api/users - list all active users (basic info for dropdowns)
router.get('/', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const users = await UserModel.findAll({ is_active: true });
    const userList = users.map(u => ({
      id: u.id,
      full_name: u.full_name,
      email: u.email,
      role: u.role,
    }));
    res.json({ users: userList });
  } catch (err: any) {
    console.error('List users error:', err);
    res.status(500).json({ error: 'Failed to list users' });
  }
});

export default router;
