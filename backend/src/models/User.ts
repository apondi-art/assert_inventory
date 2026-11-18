import db from '../config/db.config.js';
import bcrypt from 'bcryptjs';

export interface User {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  phone?: string;
  role: 'admin' | 'dept_head' | 'officer';
  department_id?: string;
  is_active: boolean;
  isDeptHead?: boolean;
  staffRoles?: string[];
  created_at: Date;
  updated_at: Date;
}

export interface CreateUserInput {
  email: string;
  password: string;
  full_name: string;
  phone?: string;
  role?: 'admin' | 'dept_head' | 'officer' | 'citizen';
  department_id?: string;
}

export const UserModel = {
  async findByEmail(email: string): Promise<User | undefined> {
    return db('users').where({ email: email.toLowerCase() }).first();
  },

  async findById(id: string): Promise<User | undefined> {
    return db('users').where({ id }).first();
  },

  async create(input: CreateUserInput): Promise<User> {
    const password_hash = await bcrypt.hash(input.password, 12);
    
    const [user] = await db('users')
      .insert({
        email: input.email.toLowerCase(),
        password_hash,
        full_name: input.full_name,
        phone: input.phone,
        role: input.role || 'officer',
        department_id: input.department_id,
        is_active: true,
      })
      .returning('*');

    return user;
  },

  async update(id: string, updates: Partial<User>): Promise<User | undefined> {
    const [user] = await db('users')
      .where({ id })
      .update({
        ...updates,
        updated_at: db.fn.now(),
      })
      .returning('*');

    return user;
  },

  async delete(id: string): Promise<boolean> {
    const deleted = await db('users').where({ id }).del();
    return deleted > 0;
  },

  async findAll(filters?: { role?: string; department_id?: string; is_active?: boolean }): Promise<User[]> {
    let query = db('users').select('*');
    
    if (filters?.role) {
      query = query.where({ role: filters.role });
    }
    if (filters?.department_id) {
      query = query.where({ department_id: filters.department_id });
    }
    if (filters?.is_active !== undefined) {
      query = query.where({ is_active: filters.is_active });
    }
    
    return query.orderBy('created_at', 'desc');
  },

  async verifyPassword(user: User, password: string): Promise<boolean> {
    return bcrypt.compare(password, user.password_hash);
  },

  async updatePassword(id: string, newPassword: string): Promise<boolean> {
    const password_hash = await bcrypt.hash(newPassword, 12);
    const updated = await db('users')
      .where({ id })
      .update({
        password_hash,
        updated_at: db.fn.now(),
      });

    return updated > 0;
  },
};
