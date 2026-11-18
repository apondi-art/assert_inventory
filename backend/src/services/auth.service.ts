import { v4 as uuidv4 } from 'uuid';
import db from '../config/db.config.js';
import { UserModel, CreateUserInput } from '../models/User.js';
import { StaffModel } from '../models/Staff.js';
import { generateToken } from '../config/jwt.config.js';
import { sendPasswordResetEmail } from '../utils/mailer.js';
import { frontendUrl } from '../config/mail.config.js';
import { validatePasswordRequirements } from '../utils/passwordStrength.js';
import { Position } from './staff.service.js';
import { NotificationService } from './notification.service.js';

export interface RegisterInput {
  email: string;
  password: string;
  full_name: string;
  phone?: string;
  invite_token?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface ForgotPasswordInput {
  email: string;
}

export interface ResetPasswordInput {
  token: string;
  password: string;
  confirm_password: string;
}

export interface ChangePasswordInput {
  userId: string;
  current_password: string;
  new_password: string;
  confirm_password: string;
}

export interface AuthResult {
  token: string;
  user: Omit<import('../models/User.js').User, 'password_hash'>;
  message: string;
}

export const AuthService = {
  async register(input: RegisterInput): Promise<AuthResult> {
    const { email, password, full_name, phone, invite_token } = input;

    const passwordValidation = validatePasswordRequirements(password);
    if (!passwordValidation.valid) {
      throw { status: 400, message: 'Password does not meet requirements', errors: passwordValidation.errors };
    }

    const existingUser = await UserModel.findByEmail(email);
    if (existingUser) {
      throw { status: 400, message: 'Email already registered' };
    }

    if (!invite_token) {
      throw { status: 403, message: 'Registration is by invitation only' };
    }

    // First, check if the token exists at all
    const tokenRecord = await db('email_invitations')
      .where({ token: invite_token })
      .first();

    if (!tokenRecord) {
      throw { status: 400, message: 'Invalid invitation token' };
    }

    // Check if token has already been used
    if (tokenRecord.is_used) {
      // Check if user already registered with this email
      const existingUser = await db('users')
        .where({ email: tokenRecord.email })
        .first();
      
      if (existingUser) {
        throw { 
          status: 400, 
          message: 'This invitation has already been used. Please login with your credentials.',
          code: 'ALREADY_REGISTERED'
        };
      }
      throw { status: 400, message: 'This invitation has already been used.' };
    }

    // Check if token is expired
    if (new Date(tokenRecord.expires_at) <= new Date()) {
      throw { status: 400, message: 'This invitation has expired. Please request a new invitation.' };
    }

    const invitation = tokenRecord;

    if (invitation.email.toLowerCase() !== email.toLowerCase()) {
      throw { status: 400, message: 'This invitation was sent to a different email address' };
    }

    const role: Position = (invitation.position as Position) || 'officer';
    const department_id: string | null = invitation.department_id ?? null;
    let staffRoles: string[] = [];

    if (invitation.roles) {
      try {
        staffRoles = typeof invitation.roles === 'string'
          ? JSON.parse(invitation.roles)
          : invitation.roles;
      } catch {
        staffRoles = [];
      }
    }

    // Ensure OFFICER is always present for non-admin staff — it is the base role
    if (role !== 'admin' && !staffRoles.includes('OFFICER')) {
        staffRoles = ['OFFICER', ...staffRoles];
    }

    await db('email_invitations')
      .where({ id: invitation.id })
      .update({ is_used: true });

    const userInput: CreateUserInput = {
      email,
      password,
      full_name,
      phone,
      role,
      department_id: department_id ?? undefined,
    };

    const user = await UserModel.create(userInput);

    // Create a staff record when there's a dept, OR when there are roles assigned (role-only user)
    if (department_id || staffRoles.length > 0) {
      await StaffModel.create({
        user_id: user.id,
        department_id: department_id ?? null,
        is_head: role === 'dept_head',
        roles: staffRoles as any,
      });
    }

    const token = generateToken({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    const { password_hash: _password_hash, ...userWithoutPassword } = user;

    return {
      token,
      user: userWithoutPassword,
      message: 'Registration successful',
    };
  },

  async login(input: LoginInput): Promise<AuthResult> {
    const { email, password } = input;

    const user = await UserModel.findByEmail(email);
    if (!user) {
      throw { status: 401, message: 'Invalid credentials' };
    }

    if (!user.is_active) {
      throw { status: 401, message: 'Account is deactivated' };
    }

    const isValidPassword = await UserModel.verifyPassword(user, password);
    if (!isValidPassword) {
      throw { status: 401, message: 'Invalid credentials' };
    }

    const userWithRoles = await this.getUserById(user.id);

    const token = generateToken({
      id: user.id,
      email: user.email,
      role: userWithRoles?.role || user.role,
    });

    return {
      token,
      user: userWithRoles as Omit<import('../models/User.js').User, 'password_hash'>,
      message: 'Login successful',
    };
  },

  async forgotPassword(input: ForgotPasswordInput): Promise<string> {
    const { email } = input;

    const user = await UserModel.findByEmail(email);
    if (!user) {
      return 'If the email exists, a reset link will be sent';
    }

    const token = uuidv4();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await db('password_resets').insert({
      email: email.toLowerCase(),
      token,
      expires_at: expiresAt,
    });

    // Send email in the background — do not await so the API responds instantly
    sendPasswordResetEmail(email, token, frontendUrl).catch((err) => {
      console.error('Failed to send password reset email:', err);
    });

    return 'If the email exists, a reset link will be sent';
  },

  async resetPassword(input: ResetPasswordInput): Promise<string> {
    const { token, password } = input;

    const passwordValidation = validatePasswordRequirements(password);
    if (!passwordValidation.valid) {
      throw { status: 400, message: 'Password does not meet requirements', errors: passwordValidation.errors };
    }

    // First, check if the token exists at all
    const tokenRecord = await db('password_resets')
      .where({ token })
      .first();

    if (!tokenRecord) {
      throw { status: 400, message: 'Invalid reset token' };
    }

    // Check if token has already been used
    if (tokenRecord.is_used) {
      throw { 
        status: 400, 
        message: 'This password reset link has already been used. Please request a new one if you still need to reset your password.',
        code: 'TOKEN_ALREADY_USED'
      };
    }

    // Check if token is expired
    if (new Date(tokenRecord.expires_at) <= new Date()) {
      throw { status: 400, message: 'This password reset link has expired. Please request a new one.' };
    }

    const resetRecord = tokenRecord;

    const user = await UserModel.findByEmail(resetRecord.email);
    if (!user) {
      throw { status: 404, message: 'User not found' };
    }

    await UserModel.updatePassword(user.id, password);

    await db('password_resets')
      .where({ id: resetRecord.id })
      .update({ is_used: true });

    // Notify user about password reset completion
    NotificationService.onPasswordResetCompleted(user.id).catch(console.error);

    return 'Password reset successful';
  },

  async changePassword(input: ChangePasswordInput): Promise<string> {
    const { userId, current_password, new_password, confirm_password } = input;

    if (new_password !== confirm_password) {
      throw { status: 400, message: 'Passwords do not match' };
    }

    const passwordValidation = validatePasswordRequirements(new_password);
    if (!passwordValidation.valid) {
      throw { status: 400, message: 'Password does not meet requirements', errors: passwordValidation.errors };
    }

    const user = await UserModel.findById(userId);
    if (!user) {
      throw { status: 404, message: 'User not found' };
    }

    const isValidPassword = await UserModel.verifyPassword(user, current_password);
    if (!isValidPassword) {
      throw { status: 400, message: 'Current password is incorrect' };
    }

    await UserModel.updatePassword(userId, new_password);

    // Notify user about password change
    NotificationService.onPasswordChanged(userId).catch(console.error);

    return 'Password changed successfully';
  },

  async getUserById(userId: string): Promise<(Omit<import('../models/User.js').User, 'password_hash'> & { staffRoles?: string[] }) | null> {
    const user = await UserModel.findById(userId);
    if (!user) {
      return null;
    }

    const staffRecords = await db('staff')
      .where({ user_id: userId })
      .select('roles', 'department_id', 'is_head');

    let staffRoles: string[] = [];
    let primaryDepartment: string | undefined;
    let isDeptHead = false;

    for (const record of staffRecords) {
      if (record.roles) {
        const parsed = typeof record.roles === 'string' ? JSON.parse(record.roles) : record.roles;
        staffRoles = [...staffRoles, ...parsed];
      }
      if (record.is_head) {
        isDeptHead = true;
        primaryDepartment = record.department_id;
      } else if (!primaryDepartment && record.department_id) {
        primaryDepartment = record.department_id;
      }
    }

    staffRoles = [...new Set(staffRoles)];

    // Fix role mismatch: if user has is_head but role is not dept_head, correct it
    const effectiveRole = isDeptHead && user.role !== 'admin' ? 'dept_head' : user.role;
    if (effectiveRole !== user.role) {
      await UserModel.update(user.id, { role: effectiveRole });
      user.role = effectiveRole as 'admin' | 'dept_head' | 'officer';
    }

    const { password_hash: _password_hash, ...userWithoutPassword } = user;
    return {
      ...userWithoutPassword,
      department_id: user.department_id || primaryDepartment,
      staffRoles: staffRoles.length > 0 ? staffRoles : undefined,
      isDeptHead: isDeptHead || user.role === 'dept_head',
    };
  },
};
