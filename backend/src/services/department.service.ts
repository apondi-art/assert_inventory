import db from '../config/db.config.js';
import { DepartmentModel, CreateDepartmentInput, STAFF_ROLES, StaffRole } from '../models/Department.js';
import { UserModel } from '../models/User.js';

export interface CreateDepartmentInputExtended extends CreateDepartmentInput {}

export interface UpdateDepartmentInput {
  name?: string;
  description?: string;
  head_user_id?: string | null;
  available_roles?: StaffRole[];
}

export interface DepartmentWithStaffCount {
  id: string;
  name: string;
  description?: string;
  head_user_id?: string;
  created_at: Date;
  updated_at: Date;
  staff_count: number;
  head_name?: string;
  head_email?: string;
}

export const DepartmentService = {
  async findAll(): Promise<DepartmentWithStaffCount[]> {
    const departments = await DepartmentModel.findAll();

    const departmentsWithCount = await Promise.all(
      departments.map(async (dept) => {
        const staffCount = await DepartmentModel.getStaffCount(dept.id);
        return {
          ...dept,
          staff_count: staffCount,
        };
      })
    );

    return departmentsWithCount;
  },

  async findById(id: string): Promise<DepartmentWithStaffCount | null> {
    const department = await DepartmentModel.findById(id);
    if (!department) {
      return null;
    }

    const staffCount = await DepartmentModel.getStaffCount(department.id);

    return {
      ...department,
      staff_count: staffCount,
    };
  },

  async create(input: CreateDepartmentInputExtended): Promise<import('../models/Department.js').Department> {
    const { name, description, head_user_id, available_roles } = input;

    if (!available_roles || available_roles.length === 0) {
      throw { status: 400, message: 'At least one role must be selected for the department' };
    }

    const invalidRoles = available_roles.filter(role => !STAFF_ROLES.includes(role));
    if (invalidRoles.length > 0) {
      throw { status: 400, message: `Invalid roles: ${invalidRoles.join(', ')}` };
    }

    const existingDept = await DepartmentModel.findByName(name);
    if (existingDept) {
      throw { status: 400, message: 'Department with this name already exists' };
    }

    if (head_user_id) {
      const user = await UserModel.findById(head_user_id);
      if (!user) {
        throw { status: 400, message: 'Head user not found' };
      }
    }

    const roles = available_roles
      ? [...new Set([...available_roles, 'OFFICER' as StaffRole])]
      : ['OFFICER' as StaffRole];

    const department = await db.transaction(async (trx) => {
      if (head_user_id) {
        await trx('users').where({ id: head_user_id }).update({ role: 'dept_head', updated_at: db.fn.now() });
      }

      const [department] = await trx('departments')
        .insert({
          name,
          description,
          head_user_id,
          available_roles: JSON.stringify(roles),
        })
        .returning('*');

      if (head_user_id) {
        await trx('staff').insert({
          user_id: head_user_id,
          department_id: department.id,
          is_head: true,
          roles: JSON.stringify(roles),
        });
      }

      return department;
    });

    return department;
  },

  async update(id: string, input: UpdateDepartmentInput): Promise<import('../models/Department.js').Department> {
    const department = await DepartmentModel.findById(id);
    if (!department) {
      throw { status: 404, message: 'Department not found' };
    }

    if (input.name && input.name.toLowerCase() !== department.name.toLowerCase()) {
      const existingDept = await DepartmentModel.findByName(input.name);
      if (existingDept) {
        throw { status: 400, message: 'Department with this name already exists' };
      }
    }

    if (input.available_roles !== undefined) {
      if (input.available_roles.length === 0) {
        throw { status: 400, message: 'At least one role must be selected for the department' };
      }
      const invalidRoles = input.available_roles.filter(role => !STAFF_ROLES.includes(role));
      if (invalidRoles.length > 0) {
        throw { status: 400, message: `Invalid roles: ${invalidRoles.join(', ')}` };
      }
    }

    const oldHeadId = department.head_user_id;
    const newHeadId = input.head_user_id;

    if (newHeadId !== undefined && newHeadId !== null) {
      const user = await UserModel.findById(newHeadId);
      if (!user) {
        throw { status: 400, message: 'Head user not found' };
      }
    }

    const updated = await db.transaction(async (trx) => {
      if (newHeadId !== undefined) {
        if (oldHeadId && oldHeadId !== newHeadId) {
          await trx('staff')
            .where({ user_id: oldHeadId, department_id: id })
            .del();

          await trx('users').where({ id: oldHeadId }).update({ role: 'officer', updated_at: db.fn.now() });
        }

        if (newHeadId) {
          await trx('users').where({ id: newHeadId }).update({ role: 'dept_head', updated_at: db.fn.now() });

          const existingStaff = await trx('staff')
            .where({ user_id: newHeadId, department_id: id })
            .first();

          if (!existingStaff) {
            await trx('staff').insert({
              user_id: newHeadId,
              department_id: id,
              is_head: true,
            });
          } else {
            await trx('staff')
              .where({ user_id: newHeadId, department_id: id })
              .update({ is_head: true });
          }
        }
      }

      const updateData: Record<string, any> = { updated_at: db.fn.now() };
      if (input.name !== undefined) updateData.name = input.name;
      if (input.description !== undefined) updateData.description = input.description;
      if (newHeadId !== undefined) updateData.head_user_id = newHeadId ?? null;
      if (input.available_roles !== undefined) {
        updateData.available_roles = JSON.stringify([...new Set([...input.available_roles, 'OFFICER' as StaffRole])]);
      }

      const [updated] = await trx('departments')
        .where({ id })
        .update(updateData)
        .returning('*');

      return updated;
    });

    return updated!;
  },

  async delete(id: string): Promise<void> {
    const department = await DepartmentModel.findById(id);
    if (!department) {
      throw { status: 404, message: 'Department not found' };
    }

    const staffCount = await DepartmentModel.getStaffCount(id);
    if (staffCount > 0) {
      throw { status: 400, message: 'Cannot delete department with staff members' };
    }

    await DepartmentModel.delete(id);
  },
};
