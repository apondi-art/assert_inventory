import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || '/api';

export const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    // Only redirect to login for 401 errors if NOT from the login endpoint itself
    if (error.response?.status === 401) {
      const isLoginRequest = error.config?.url?.includes('/auth/login');
      if (!isLoginRequest && typeof window !== 'undefined') {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export class BaseApiService<T, CreateDTO = Partial<T>, UpdateDTO = Partial<T>> {
  constructor(protected endpoint: string) {}

  async list(params?: Record<string, unknown>): Promise<{ [key: string]: T[] }> {
    const { data } = await api.get(this.endpoint, { params });
    return data;
  }

  async getById(id: string): Promise<T> {
    const { data } = await api.get(`${this.endpoint}/${id}`);
    return data;
  }

  async create(payload: CreateDTO): Promise<T> {
    const { data } = await api.post(this.endpoint, payload);
    return data;
  }

  async update(id: string, payload: UpdateDTO): Promise<T> {
    const { data } = await api.put(`${this.endpoint}/${id}`, payload);
    return data;
  }

  async delete(id: string): Promise<T> {
    const { data } = await api.delete(`${this.endpoint}/${id}`);
    return data;
  }
}
