import { api, BaseApiService } from './base';
import { Staff, Invitation, StaffRole } from '../types';

class StaffApiService extends BaseApiService<Staff> {
  constructor() { super('/staff'); }
  async getMyDepartments() { return api.get<{ staff: Staff[] }>('/staff/my-departments').then(r => r.data); }
  async getByDepartment(departmentId: string) { return api.get<{ staff: Staff[] }>(`/staff/department/${departmentId}`).then(r => r.data); }
  async invite(staffData: { email: string; department_id?: string; position: string; roles: StaffRole[] }) { return api.post<{ message: string }>('/staff/invite', staffData).then(r => r.data); }
  async getInvitations() { return api.get<{ invitations: Invitation[] }>('/staff/invitations').then(r => r.data); }
  async cancelInvitation(id: string) { return api.delete<{ message: string }>(`/staff/invitations/${id}`).then(r => r.data); }
  async toggleActive(userId: string, isActive: boolean) { return api.patch<{ message: string; user: Staff }>(`/staff/${userId}/toggle-active`, { is_active: isActive }).then(r => r.data); }
  async transfer(userId: string, targetDepartmentId: string, newRoles: StaffRole[]) { return api.post<{ message: string }>(`/staff/${userId}/transfer`, { target_department_id: targetDepartmentId, new_roles: newRoles }).then(r => r.data); }
}
export const staffApi = new StaffApiService();
