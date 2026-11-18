import db from '../config/db.config.js';
import { StaffRole } from './Department.js';

export interface Staff {
  id: string;
  user_id: string;
  department_id: string | null;
  is_head: boolean;
  roles?: StaffRole[];
  created_at: Date;
  updated_at: Date;
}

export interface CreateStaffInput {
  user_id: string;
  department_id?: string | null;
  is_head?: boolean;
  roles?: StaffRole[];
}

export const StaffModel = {
  async findById(id: string): Promise<Staff | undefined> {
    return db('staff').where({ id }).first();
  },

  async findByUserAndDepartment(userId: string, departmentId: string): Promise<Staff | undefined> {
    return db('staff')
      .where({ user_id: userId, department_id: departmentId })
      .first();
  },

  async findByDepartment(departmentId: string): Promise<Staff[]> {
    return db('staff')
      .select(
        'staff.*',
        'users.full_name',
        'users.email',
        'users.phone',
        'users.role'
      )
      .join('users', 'staff.user_id', 'users.id')
      .where({ 'staff.department_id': departmentId })
      .orderBy('staff.is_head', 'desc')
      .orderBy('staff.created_at', 'asc');
  },

  async findByUser(userId: string): Promise<Staff[]> {
    return db('staff')
      .select(
        'staff.*',
        'departments.name as department_name'
      )
      .leftJoin('departments', 'staff.department_id', 'departments.id')
      .where({ 'staff.user_id': userId });
  },

  async create(input: CreateStaffInput): Promise<Staff> {
    // OFFICER is the base role every non-head staff member must have.
    // Enforce it here so all creation paths are consistent.
    const baseRoles = input.roles ?? [];
    const resolvedRoles = baseRoles.includes('OFFICER')
      ? baseRoles
      : ['OFFICER', ...baseRoles];

    const [staff] = await db('staff')
      .insert({
        user_id: input.user_id,
        department_id: input.department_id,
        is_head: input.is_head || false,
        roles: JSON.stringify(resolvedRoles),
      })
      .returning('*');

    return staff;
  },

  async update(id: string, updates: Partial<Staff>): Promise<Staff | undefined> {
    const updateData: Record<string, any> = {
      ...updates,
      updated_at: db.fn.now(),
    };
    
    if (updates.roles !== undefined) {
      updateData.roles = JSON.stringify(updates.roles);
    }

    const [staff] = await db('staff')
      .where({ id })
      .update(updateData)
      .returning('*');

    return staff;
  },

  async delete(id: string): Promise<boolean> {
    const deleted = await db('staff').where({ id }).del();
    return deleted > 0;
  },

  async deleteByUserAndDepartment(userId: string, departmentId: string): Promise<boolean> {
    const deleted = await db('staff')
      .where({ user_id: userId, department_id: departmentId })
      .del();
    return deleted > 0;
  },

  async setAsHead(staffId: string, departmentId: string): Promise<void> {
    await db('staff')
      .where({ department_id: departmentId })
      .update({ is_head: false });

    await db('staff')
      .where({ id: staffId })
      .update({ is_head: true, updated_at: db.fn.now() });
  },

  async findHeads(): Promise<Staff[]> {
    return db('staff')
      .select(
        'staff.*',
        'users.full_name',
        'users.email',
        'departments.name as department_name'
      )
      .join('users', 'staff.user_id', 'users.id')
      .leftJoin('departments', 'staff.department_id', 'departments.id')
      .where({ 'staff.is_head': true });
  },
};
