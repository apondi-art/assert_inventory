import db from '../config/db.config.js';

export type StaffRole = 'OFFICER' | 'INITIATOR' | 'FINANCE_CONTROLLER' | 'IMPLEMENTATION_OFFICER' | 'COMPLAINT_OFFICER' | 'ASSET_OFFICER';

export const STAFF_ROLES: StaffRole[] = [
  'OFFICER',
  'INITIATOR',
  'FINANCE_CONTROLLER',
  'IMPLEMENTATION_OFFICER',
  'COMPLAINT_OFFICER',
  'ASSET_OFFICER',
];

export interface Department {
  id: string;
  name: string;
  description?: string;
  head_user_id?: string;
  available_roles?: StaffRole[];
  created_at: Date;
  updated_at: Date;
}

export interface CreateDepartmentInput {
  name: string;
  description?: string;
  head_user_id?: string;
  available_roles?: StaffRole[];
}

export const DepartmentModel = {
  async findById(id: string): Promise<Department | undefined> {
    return db('departments').where({ id }).first();
  },

  async findByName(name: string): Promise<Department | undefined> {
    return db('departments').whereRaw('LOWER(name) = ?', [name.toLowerCase()]).first();
  },

  async create(input: CreateDepartmentInput): Promise<Department> {
    const roles = input.available_roles
      ? [...new Set([...input.available_roles, 'OFFICER'])]
      : ['OFFICER'];
    const [department] = await db('departments')
      .insert({
        name: input.name,
        description: input.description,
        head_user_id: input.head_user_id,
        available_roles: JSON.stringify(roles),
      })
      .returning('*');

    return department;
  },

  async update(id: string, updates: Partial<Department>): Promise<Department | undefined> {
    const updateData: Record<string, any> = {
      ...updates,
      updated_at: db.fn.now(),
    };
    
    if (updates.available_roles !== undefined) {
      updateData.available_roles = JSON.stringify([...new Set([...updates.available_roles, 'OFFICER'])]);
    }

    const [department] = await db('departments')
      .where({ id })
      .update(updateData)
      .returning('*');

    return department;
  },

  async delete(id: string): Promise<boolean> {
    const deleted = await db('departments').where({ id }).del();
    return deleted > 0;
  },

  async findAll(): Promise<Department[]> {
    return db('departments')
      .select(
        'departments.*',
        'users.full_name as head_name',
        'users.email as head_email'
      )
      .leftJoin('users', 'departments.head_user_id', 'users.id')
      .orderBy('departments.created_at', 'desc');
  },

  async setHead(departmentId: string, userId: string | null): Promise<Department | undefined> {
    return this.update(departmentId, { head_user_id: userId || undefined });
  },

  async getStaffCount(departmentId: string): Promise<number> {
    const result = await db('staff')
      .where({ department_id: departmentId })
      .count('* as count')
      .first();
    return Number(result?.count || 0);
  },
};
