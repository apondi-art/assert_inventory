import { api } from './base';
import { AuthResponse, User } from '../types';

export const authApi = {
  login: async (email: string, password: string): Promise<AuthResponse> => {
    const { data } = await api.post<AuthResponse>('/auth/login', { email, password });
    return data;
  },

  register: async (userData: {
    email: string;
    password: string;
    full_name: string;
    phone?: string;
    invite_token?: string;
  }): Promise<AuthResponse> => {
    const { data } = await api.post<AuthResponse>('/auth/register', userData);
    return data;
  },

  forgotPassword: async (email: string): Promise<{ message: string }> => {
    const { data } = await api.post<{ message: string }>('/auth/forgot-password', { email });
    return data;
  },

  resetPassword: async (token: string, password: string, confirm_password: string): Promise<{ message: string }> => {
    const { data } = await api.post<{ message: string }>('/auth/reset-password', {
      token,
      password,
      confirm_password,
    });
    return data;
  },

  getMe: async (): Promise<{ user: User }> => {
    const { data } = await api.get<{ user: User }>('/auth/me');
    return data;
  },

  changePassword: async (current_password: string, new_password: string, confirm_password: string): Promise<{ message: string }> => {
    const { data } = await api.post<{ message: string }>('/auth/change-password', {
      current_password,
      new_password,
      confirm_password,
    });
    return data;
  },
};
