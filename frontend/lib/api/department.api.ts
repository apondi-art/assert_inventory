import { BaseApiService } from './base';
import { Department, StaffRole } from '../types';

type CreateDepartmentInput = {
  name: string;
  description?: string;
  head_user_id?: string;
  available_roles: StaffRole[];
};

export const departmentApi = new BaseApiService<Department, CreateDepartmentInput, Partial<CreateDepartmentInput>>('/departments');
