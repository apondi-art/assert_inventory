import { v4 as uuidv4 } from 'uuid';
import db from '../config/db.config.js';
import { StaffModel } from '../models/Staff.js';
import { DepartmentModel, StaffRole } from '../models/Department.js';
import { UserModel } from '../models/User.js';
import { sendStaffInvitationEmail } from '../utils/mailer.js';
import { frontendUrl } from '../config/mail.config.js';
import { NotificationService } from './notification.service.js';

export type Position = 'admin' | 'dept_head' | 'officer';

export interface InviteStaffInput {
  email: string;
  department_id?: string | null;
  position: Position;
  roles?: StaffRole[];
}

export interface UpdateStaffInput {
  is_head?: boolean;
  roles?: StaffRole[];
}

export interface StaffWithUserInfo {
  id: string;
  user_id: string;
  department_id: string;
  position?: string;
  is_head: boolean;
  roles?: StaffRole[];
  created_at: Date;
  updated_at: Date;
  full_name: string;
  email: string;
  phone?: string;
  user_role: string;
  department_name?: string;
}

export const StaffService = {
  async findByDepartment(departmentId: string, user?: { id: string; role: string }): Promise<StaffWithUserInfo[]> {
    const department = await DepartmentModel.findById(departmentId);
    if (!department) {
      throw { status: 404, message: 'Department not found' };
    }

    if (user?.role === 'dept_head') {
      const staff = await StaffModel.findByUserAndDepartment(user.id, departmentId);
      if (!staff || !staff.is_head) {
        throw { status: 403, message: 'Access denied' };
      }
    }

    const staff = await StaffModel.findByDepartment(departmentId);
    return staff as unknown as StaffWithUserInfo[];
  },

  async findMyDepartments(userId: string): Promise<StaffWithUserInfo[]> {
    const staff = await StaffModel.findByUser(userId);
    return staff as unknown as StaffWithUserInfo[];
  },

  async invite(input: InviteStaffInput): Promise<{ email: string; department_id?: string | null; position: Position; roles?: StaffRole[]; user_id?: string; reactivated?: boolean }> {
    const { email, department_id, position, roles } = input;

    const isAdmin = position === 'admin';

    // Validate dept + roles only when a department is provided
    let department: import('../models/Department.js').Department | null = null;
    if (!isAdmin && department_id) {
      department = (await DepartmentModel.findById(department_id)) ?? null;
      if (!department) {
        throw { status: 404, message: 'Department not found' };
      }

      let availableRoles: string[] = [];
      if (department.available_roles) {
        availableRoles = typeof department.available_roles === 'string'
          ? JSON.parse(department.available_roles)
          : department.available_roles;
      }

      const resolvedRoles = roles && roles.length > 0
        ? roles
        : ['OFFICER']; // Default to OFFICER

      const invalidRoles = resolvedRoles.filter(role => !availableRoles.includes(role));
      if (invalidRoles.length > 0) {
        throw { status: 400, message: `Invalid roles for this department: ${invalidRoles.join(', ')}. Available roles: ${availableRoles.join(', ')}` };
      }
    }

    const validPositions: Position[] = ['admin', 'dept_head', 'officer'];
    if (!validPositions.includes(position)) {
      throw { status: 400, message: `Invalid position: ${position}` };
    }

    const existingUser = await UserModel.findByEmail(email);

    // Check if user exists
    if (existingUser) {
      // User is inactive — reactivate them
      if (!existingUser.is_active) {
        console.log(`[StaffService] Reactivating inactive user: ${existingUser.id}`);

        await UserModel.update(existingUser.id, {
          is_active: true,
          department_id: department_id ?? undefined,
          role: position,
          updated_at: new Date()
        });

        if (!isAdmin && department_id) {
          // Check if staff record already exists for this department
          const existingStaff = await StaffModel.findByUserAndDepartment(existingUser.id, department_id);
          if (existingStaff) {
            // Update existing staff record
            await StaffModel.update(existingStaff.id, {
              is_head: position === 'dept_head',
              roles: roles ?? existingStaff.roles,
              updated_at: new Date()
            });
          } else {
            await StaffModel.create({
              user_id: existingUser.id,
              department_id,
              is_head: position === 'dept_head',
              roles: roles ?? [],
            });
          }

          if (position === 'dept_head') {
            // Step down current head of department
            const currentHead = await db('staff')
              .where({ department_id, is_head: true })
              .whereNot({ user_id: existingUser.id })
              .first();
            if (currentHead) {
              await StaffModel.update(currentHead.id, { is_head: false });
              const otherHeadRecords = await db('staff')
                .where({ user_id: currentHead.user_id, is_head: true })
                .whereNot({ id: currentHead.id });
              if (otherHeadRecords.length === 0) {
                await UserModel.update(currentHead.user_id, { role: 'officer' });
              }
            }
            await db('departments').where({ id: department_id }).update({ head_user_id: existingUser.id });
          }
        } else if (!isAdmin && !department_id) {
          // No department — just reactivate as officer with role-only access
          if (position === 'dept_head') {
            throw { status: 400, message: 'Department is required when inviting a Department Head position' };
          }

          const existingStaffRecords = await StaffModel.findByUser(existingUser.id);
          if (existingStaffRecords.length === 0) {
            await StaffModel.create({
              user_id: existingUser.id,
              department_id: null,
              is_head: false,
              roles: roles && roles.length > 0 ? roles : ['OFFICER'],
            });
          }
        }

        return {
          email,
          department_id: department_id ?? null,
          position,
          roles: roles ?? [],
          user_id: existingUser.id,
          reactivated: true
        };
      }

      // User is active — check if they already have a staff record in this department
      if (!isAdmin && department_id) {
        const existingStaff = await StaffModel.findByUserAndDepartment(existingUser.id, department_id);
        if (existingStaff) {
          throw { status: 400, message: 'User is already a member of this department' };
        }

        // Active user, different department — add them
        await StaffModel.create({
          user_id: existingUser.id,
          department_id,
          is_head: position === 'dept_head',
          roles: roles ?? [],
        });

        if (position === 'dept_head') {
          const currentHead = await db('staff')
            .where({ department_id, is_head: true })
            .whereNot({ user_id: existingUser.id })
            .first();
          if (currentHead) {
            await StaffModel.update(currentHead.id, { is_head: false });
            const otherHeadRecords = await db('staff')
              .where({ user_id: currentHead.user_id, is_head: true })
              .whereNot({ id: currentHead.id });
            if (otherHeadRecords.length === 0) {
              await UserModel.update(currentHead.user_id, { role: 'officer' });
            }
          }
          await db('departments').where({ id: department_id }).update({ head_user_id: existingUser.id });
          await UserModel.update(existingUser.id, { role: 'dept_head', department_id });
        } else {
          await UserModel.update(existingUser.id, { department_id: department_id ?? existingUser.department_id });
        }

        return {
          email,
          department_id,
          position,
          roles: roles ?? [],
          user_id: existingUser.id,
          reactivated: false
        };
      }

      throw { status: 400, message: 'User with this email already exists and is active' };
    }

    // Duplicate invite check — for admin invites (no dept) just check email
    const dupQuery = db('email_invitations')
      .where({ email: email.toLowerCase(), is_used: false })
      .where('expires_at', '>', new Date());

    if (!isAdmin && department_id) {
      dupQuery.where({ department_id });
    } else if (isAdmin) {
      dupQuery.whereNull('department_id');
    }

    const existingInvite = await dupQuery.first();

    if (existingInvite) {
      const scope = isAdmin ? 'for admin access' : 'for this department';
      throw { status: 400, message: `Invitation already sent to this email ${scope}` };
    }

    const token = uuidv4();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const resolvedInviteRoles: StaffRole[] = isAdmin ? (roles ?? []) : (roles && roles.length > 0 ? roles : ['OFFICER']);

    // Save invitation to DB first so the response returns immediately
    await db('email_invitations').insert({
      email: email.toLowerCase(),
      department_id: department_id ?? null,
      position,
      token,
      roles: JSON.stringify(resolvedInviteRoles),
      expires_at: expiresAt,
    });

    // Send email in the background — do not await so the API responds instantly
    const deptLabel = department?.name ?? 'KatIMS Administration';
    sendStaffInvitationEmail(email, token, deptLabel, frontendUrl).catch((err) => {
      console.error('Failed to send staff invitation email:', err);
    });

    return { email, department_id: department_id ?? null, position, roles: resolvedInviteRoles };
  },

  async update(staffId: string, input: UpdateStaffInput): Promise<import('../models/Staff.js').Staff> {
    const staff = await StaffModel.findById(staffId);
    if (!staff) {
      throw { status: 404, message: 'Staff member not found' };
    }

    if (input.roles !== undefined && staff.department_id) {
      const department = await DepartmentModel.findById(staff.department_id);
      if (department) {
        let availableRoles: string[] = [];
        if (department.available_roles) {
          availableRoles = typeof department.available_roles === 'string'
            ? JSON.parse(department.available_roles)
            : department.available_roles;
        }

        const invalidRoles = input.roles.filter(role => !availableRoles.includes(role));
        if (invalidRoles.length > 0) {
          throw { status: 400, message: `Invalid roles for this department: ${invalidRoles.join(', ')}. Available roles: ${availableRoles.join(', ')}` };
        }
      }
    }

    if (input.is_head === true && staff.department_id) {
      await StaffModel.setAsHead(staffId, staff.department_id);
      await UserModel.update(staff.user_id, { role: 'dept_head' });

      const department = await DepartmentModel.findById(staff.department_id);
      if (department) {
        await DepartmentModel.update(staff.department_id, { head_user_id: staff.user_id });
      }
    } else if (input.is_head === false) {
      const userStaff = await StaffModel.findByUser(staff.user_id);
      const stillHeadElsewhere = userStaff.some(s => s.id !== staffId && s.is_head);
      if (!stillHeadElsewhere) {
        await UserModel.update(staff.user_id, { role: 'officer' });
      }
    }

    const updated = await StaffModel.update(staffId, input);
    return updated!;
  },

  async remove(staffId: string, deletedBy?: string): Promise<void> {
    const staff = await StaffModel.findById(staffId);
    if (!staff) {
      throw { status: 404, message: 'Staff member not found' };
    }

    const user = await UserModel.findById(staff.user_id);

    // Use a transaction to ensure all or nothing
    await db.transaction(async (trx) => {
      try {
        if (user) {
          // SOFT DELETE: Mark user as inactive instead of hard deleting
          // This preserves audit trail and historical data
          await trx('users').where({ id: user.id }).update({ 
            is_active: false,
            department_id: null, // Remove department association
            updated_at: new Date()
          });
          console.log(`[StaffService] User ${user.id} deactivated (soft delete)`);

          // Log the deletion for audit purposes
          await trx('staff_deletion_log').insert({
            staff_id: staffId,
            user_id: user.id,
            user_email: user.email,
            user_full_name: user.full_name,
            department_id: staff.department_id,
            deleted_by: deletedBy || null,
            deleted_at: new Date(),
            deletion_reason: 'Staff removed from department'
          });

          // Clear notifications for this user (optional - can keep for record)
          await trx('notifications').where({ user_id: user.id }).del();

          // Delete password reset tokens
          await trx('password_resets').where({ email: user.email?.toLowerCase() }).del();

          // Delete email invitations
          if (user.email) {
            await trx('email_invitations').where({ email: user.email.toLowerCase() }).del();
            console.log(`[StaffService] Invitations deleted for ${user.email}`);
          }
        }

        // Delete the staff record (user loses department access)
        await trx('staff').where({ id: staffId }).del();
        console.log(`[StaffService] Staff record ${staffId} deleted`);

      } catch (error) {
        console.error(`[StaffService] Error in transaction:`, error);
        throw error; // Re-throw to rollback transaction
      }
    });

    console.log(`[StaffService] Staff member ${staffId} soft deleted successfully. User remains in system as inactive.`);
  },

  async findPendingInvitations(user: { id: string; role: string }): Promise<object[]> {
    const query = db('email_invitations')
      .select(
        'email_invitations.id',
        'email_invitations.email',
        'email_invitations.position',
        'email_invitations.roles',
        'email_invitations.expires_at',
        'email_invitations.created_at',
        'departments.name as department_name',
        'departments.id as department_id'
      )
      .leftJoin('departments', 'email_invitations.department_id', 'departments.id')
      .where('email_invitations.is_used', false)
      .where('email_invitations.expires_at', '>', new Date())
      .orderBy('email_invitations.created_at', 'desc');

    if (user.role === 'dept_head') {
      const userStaff = await StaffModel.findByUser(user.id);
      const departmentIds = userStaff.filter(s => s.is_head).map(s => s.department_id);
      if (departmentIds.length === 0) return [];
      query.whereIn('email_invitations.department_id', departmentIds);
    } else if (user.role !== 'admin') {
      throw { status: 403, message: 'Access denied' };
    }

    return query;
  },

  async cancelInvitation(invitationId: string, user: { id: string; role: string }): Promise<void> {
    const invitation = await db('email_invitations').where({ id: invitationId }).first();
    if (!invitation) {
      throw { status: 404, message: 'Invitation not found' };
    }

    if (user.role === 'dept_head') {
      const userStaff = await StaffModel.findByUser(user.id);
      const headDeptIds = userStaff.filter(s => s.is_head).map(s => s.department_id);
      if (!headDeptIds.includes(invitation.department_id)) {
        throw { status: 403, message: 'Access denied' };
      }
    } else if (user.role !== 'admin') {
      throw { status: 403, message: 'Access denied' };
    }

    await db('email_invitations').where({ id: invitationId }).delete();
  },

  async toggleActive(userId: string, isActive: boolean, performedBy: string) {
    const user = await UserModel.findById(userId);
    if (!user) {
      throw { status: 404, message: 'User not found' };
    }

    await UserModel.update(userId, {
      is_active: isActive,
      updated_at: new Date()
    });

    // Log the activation/deactivation
    await db('user_activation_log').insert({
      user_id: userId,
      is_active: isActive,
      performed_by: performedBy,
      performed_at: new Date()
    });

    return UserModel.findById(userId);
  },

  async findAll(user: { id: string; role: string; staffRoles?: string[] }): Promise<StaffWithUserInfo[]> {
    const isAdmin = user.role === 'admin';
    const isDeptHead = user.role === 'dept_head';
    const isComplaintsStaff = user.staffRoles?.some(r => 
      ['COMPLAINT_RECEIVER', 'COMPLAINTS_MANAGER', 'COMPLAINTS_DEPARTMENT_HEAD', 'OFFICER'].includes(r)
    );

    if (isAdmin) {
      // For admin, we want to see ALL users, even inactive ones or those without staff records
      const users = await db('users')
        .select(
          'users.id as user_id',
          'users.full_name',
          'users.email',
          'users.phone',
          'users.role as user_role',
          'users.is_active',
          'staff.id as staff_id',
          'staff.department_id',
          'staff.is_head',
          'staff.roles',
          'staff.created_at',
          'staff.updated_at',
          'departments.name as department_name'
        )
        .leftJoin('staff', 'users.id', 'staff.user_id')
        .leftJoin('departments', 'staff.department_id', 'departments.id')
        .orderBy('users.is_active', 'desc') // Active users first
        .orderBy('users.full_name');

      return users.map(u => ({
        id: u.staff_id || u.user_id, // Fallback to user_id if no staff record (for ID stability in UI keys)
        user_id: u.user_id,
        department_id: u.department_id,
        is_head: u.is_head,
        roles: u.roles ? (typeof u.roles === 'string' ? JSON.parse(u.roles) : u.roles) : [],
        full_name: u.full_name,
        email: u.email,
        phone: u.phone,
        user_role: u.user_role,
        department_name: u.department_name,
        is_active: u.is_active,
        created_at: u.created_at,
        updated_at: u.updated_at
      })) as unknown as StaffWithUserInfo[];

    } else if (isDeptHead) {
      const userStaff = await StaffModel.findByUser(user.id);
      const departmentIds = userStaff.filter(s => s.department_id).map(s => s.department_id as string);

      if (departmentIds.length === 0) {
        return [];
      }

      // Dept heads only see active staff in their departments
      const staff = await db('staff')
        .select(
          'staff.*',
          'users.full_name',
          'users.email',
          'users.phone',
          'users.role as user_role',
          'users.is_active',
          'departments.name as department_name'
        )
        .join('users', 'staff.user_id', 'users.id')
        .leftJoin('departments', 'staff.department_id', 'departments.id')
        .whereIn('staff.department_id', departmentIds)
        .orderBy('departments.name')
        .orderBy('staff.is_head', 'desc');
        
      return staff as unknown as StaffWithUserInfo[];

    } else if (isComplaintsStaff) {
      const staff = await db('staff')
        .select(
          'staff.*',
          'users.full_name',
          'users.email',
          'users.phone',
          'users.role as user_role',
          'users.is_active',
          'departments.name as department_name'
        )
        .join('users', 'staff.user_id', 'users.id')
        .leftJoin('departments', 'staff.department_id', 'departments.id')
        .orderBy('departments.name')
        .orderBy('staff.is_head', 'desc');
        
      return staff as unknown as StaffWithUserInfo[];
    } else {
      throw { status: 403, message: 'Access denied' };
    }
  },

  async transfer(userId: string, targetDepartmentId: string, newRoles: StaffRole[], performedBy: string) {
    // Verify target department exists
    const targetDept = await db('departments').where({ id: targetDepartmentId }).first();
    if (!targetDept) {
      throw { status: 404, message: 'Target department not found' };
    }

    // Get user details before transfer
    const user = await UserModel.findById(userId);
    if (!user) {
      throw { status: 404, message: 'User not found' };
    }

    if (user.role === 'admin') {
      throw { status: 403, message: 'Admin users cannot be transferred' };
    }

    const staffRecords = await db('staff').where({ user_id: userId });

    // No staff record yet (user was invited without a department) — create one
    if (staffRecords.length === 0) {
      await db.transaction(async (trx) => {
        await StaffModel.create({
          user_id: userId,
          department_id: targetDepartmentId,
          is_head: false,
          roles: newRoles,
        });

        await trx('users').where({ id: userId }).update({
          department_id: targetDepartmentId,
          role: 'officer',
          updated_at: new Date(),
        });
      });

      return { message: 'User assigned to department successfully' };
    }

    // Existing staff record — perform transfer
    const staff = staffRecords[0];
    const fromDepartmentId = staff.department_id;

    if (fromDepartmentId === targetDepartmentId) {
      // Same department — just update roles
      await db.transaction(async (trx) => {
        await trx('staff').where({ id: staff.id }).update({
          roles: JSON.stringify(newRoles),
          updated_at: new Date(),
        });
      });

      return { message: 'Staff roles updated successfully' };
    }

    // Different department — full transfer
    await db.transaction(async (trx) => {
      let oldRolesParsed: string[] = [];
      if (staff.roles) {
        try {
          oldRolesParsed = JSON.parse(staff.roles);
        } catch {
          oldRolesParsed = typeof staff.roles === 'string'
            ? staff.roles.split(',').map((r: string) => r.trim()).filter(Boolean)
            : staff.roles;
        }
      }

      await trx('staff_transfer_log').insert({
        staff_id: staff.id,
        user_id: userId,
        from_department_id: fromDepartmentId,
        to_department_id: targetDepartmentId,
        old_roles: JSON.stringify(oldRolesParsed),
        new_roles: JSON.stringify(newRoles),
        performed_by: performedBy,
        transferred_at: new Date(),
      });

      // Step down from old department head if applicable
      if (staff.is_head && fromDepartmentId) {
        await trx('staff').where({ id: staff.id }).update({ is_head: false, updated_at: new Date() });

        // Check if user is still head of any other department
        const otherHeadRecords = await trx('staff')
          .where({ user_id: userId, is_head: true })
          .whereNot({ id: staff.id });
        if (otherHeadRecords.length === 0) {
          await trx('users').where({ id: userId }).update({ role: 'officer', updated_at: new Date() });
        }
      }

      // Update staff record
      await trx('staff').where({ id: staff.id }).update({
        department_id: targetDepartmentId,
        roles: JSON.stringify(newRoles),
        is_head: false,
        updated_at: new Date(),
      });

      // Update user's primary department and role
      let newUserRole = user.role;
      if (staff.is_head) {
        const otherHeadRecords = await trx('staff')
          .where({ user_id: userId, is_head: true })
          .whereNot({ id: staff.id });
        if (otherHeadRecords.length === 0) {
          newUserRole = 'officer';
        }
      }

      await trx('users').where({ id: userId }).update({
        department_id: targetDepartmentId,
        role: newUserRole,
        updated_at: new Date(),
      });
    });

    // Send notifications
    if (fromDepartmentId) {
      NotificationService.onStaffTransferred(
        { id: user.id, full_name: user.full_name, email: user.email },
        fromDepartmentId,
        targetDepartmentId,
        newRoles
      ).catch(console.error);
    }

    return { message: 'User transferred successfully' };
  },
};
