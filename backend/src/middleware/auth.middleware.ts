import { Request, Response, NextFunction } from 'express';
import { verifyToken, JwtPayload } from '../config/jwt.config.js';
import db from '../config/db.config.js';

export interface AuthRequest extends Request {
  user?: JwtPayload & { staffRoles?: string[] };
}

export type Role = 'admin' | 'dept_head' | 'officer';

export const authenticate = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);

    if (!decoded) {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }

    const user = await db('users')
      .where({ id: decoded.id, is_active: true })
      .first();

    if (!user) {
      res.status(401).json({ error: 'User not found or inactive' });
      return;
    }

    // Fetch staff roles
    const staffRecords = await db('staff')
      .where({ user_id: decoded.id })
      .select('roles');

    let staffRoles: string[] = [];
    for (const record of staffRecords) {
      if (record.roles) {
        const parsed = typeof record.roles === 'string' ? JSON.parse(record.roles) : record.roles;
        staffRoles = [...staffRoles, ...parsed];
      }
    }
    staffRoles = [...new Set(staffRoles)];

    req.user = { ...decoded, staffRoles: staffRoles.length > 0 ? staffRoles : undefined };
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({ error: 'Authentication error' });
  }
};

export const authorize = (...allowedRoles: Role[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    if (!allowedRoles.includes(req.user.role as Role)) {
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }

    next();
  };
};

export const optionalAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const decoded = verifyToken(token);

      if (decoded) {
        const user = await db('users')
          .where({ id: decoded.id, is_active: true })
          .first();

        if (user) {
          req.user = decoded;
        }
      }
    }

    next();
  } catch {
    next();
  }
};
