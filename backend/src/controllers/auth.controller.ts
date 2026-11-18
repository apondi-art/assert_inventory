import { Request, Response } from 'express';
import Joi from 'joi';
import { AuthService } from '../services/auth.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { joiPhoneValidator } from '../utils/phoneValidation.js';

const registerSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
  full_name: Joi.string().min(2).max(255).required(),
  phone: Joi.string().max(20).optional().custom(joiPhoneValidator),
  invite_token: Joi.string().optional(),
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
});

const forgotPasswordSchema = Joi.object({
  email: Joi.string().email().required(),
});

const resetPasswordSchema = Joi.object({
  token: Joi.string().required(),
  password: Joi.string().required(),
  confirm_password: Joi.string().valid(Joi.ref('password')).required(),
});

export const AuthController = {
  register: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { error, value } = registerSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const result = await AuthService.register(value);
    res.status(201).json(result);
  }),

  login: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { error, value } = loginSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const result = await AuthService.login(value);
    res.json(result);
  }),

  forgotPassword: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { error, value } = forgotPasswordSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const message = await AuthService.forgotPassword(value);
    res.json({ message });
  }),

  resetPassword: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { error, value } = resetPasswordSchema.validate(req.body);
    if (error) {
      const err: any = new Error(error.details[0].message);
      err.status = 400;
      throw err;
    }

    const message = await AuthService.resetPassword(value);
    res.json({ message });
  }),

  getMe: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = (req as any).user?.id;
    if (!userId) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    const user = await AuthService.getUserById(userId);
    if (!user) {
      const err: any = new Error('User not found');
      err.status = 404;
      throw err;
    }

    res.json({ user });
  }),

  changePassword: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = (req as any).user?.id;
    if (!userId) {
      const err: any = new Error('Unauthorized');
      err.status = 401;
      throw err;
    }

    const { current_password, new_password, confirm_password } = req.body;

    const message = await AuthService.changePassword({
      userId,
      current_password,
      new_password,
      confirm_password,
    });

    res.json({ message });
  }),
};
