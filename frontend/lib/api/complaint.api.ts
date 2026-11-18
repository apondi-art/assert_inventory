import { api } from './base';
import { Complaint, ComplaintCategory, ComplaintStatus, ComplaintStats, ComplaintAttachment, CommitteeMember } from '../types';

class ComplaintApiService {
  constructor() {}

  async getById(id: string | number) {
    return api.get<{ complaint: Complaint }>(`/complaints/${id}`).then(r => r.data);
  }

  async list(filters?: {
    status?: ComplaintStatus;
    department_id?: string;
    category_id?: string;
    priority?: string;
    complaint_officer_id?: string;
  }) {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.department_id) params.append('department_id', filters.department_id);
    if (filters?.category_id) params.append('category_id', filters.category_id);
    if (filters?.priority) params.append('priority', filters.priority);
    if (filters?.complaint_officer_id) params.append('complaint_officer_id', filters.complaint_officer_id);
    
    const query = params.toString() ? `?${params.toString()}` : '';
    return api.get<{ complaints: Complaint[] }>(`/complaints${query}`).then(r => r.data);
  }

  async create(data: {
    citizen_contact: { name: string; phone: string; email?: string };
    description: string;
    location: { address: string; sub_county?: string; ward?: string; village?: string };
    category_id?: string;
    priority?: string;
    department_id?: string;
  }) {
    return api.post<{ complaint: Complaint }>('/complaints', data).then(r => r.data);
  }

  async resolve(complaintId: string | number, resolution_details: string, documents?: { file_path: string; description: string }[]) {
    return api.post<{ complaint: Complaint }>(`/complaints/${complaintId}/resolve`, {
      resolution_details,
      documents,
    }).then(r => r.data);
  }

  async close(complaintId: string | number, comment?: string) {
    return api.post<{ complaint: Complaint }>(`/complaints/${complaintId}/close`, { comment }).then(r => r.data);
  }

  async getStats(departmentId?: string) {
    const query = departmentId ? `?department_id=${departmentId}` : '';
    return api.get<{ stats: ComplaintStats }>(`/complaints/stats${query}`).then(r => r.data);
  }

  async getFilterCounts() {
    return api.get<{
      byDepartment: { department_id: string; count: string }[];
      byCategory: { category_id: string; count: string }[];
      byStatus: { status: string; count: string }[];
    }>('/complaints/filter-counts').then(r => r.data);
  }

  // File attachments
  async uploadAttachment(complaintId: string | number, file: File, description?: string, type?: 'submission' | 'resolution' | 'supporting_evidence' | 'other') {
    const formData = new FormData();
    formData.append('file', file);
    if (description) formData.append('description', description);
    if (type) formData.append('type', type);
    return api.post<{ attachment: ComplaintAttachment }>(`/complaints/${complaintId}/attachments`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data);
  }

  async deleteAttachment(complaintId: string | number, attachmentId: string | number) {
    return api.delete<{ message: string }>(`/complaints/${complaintId}/attachments/${attachmentId}`).then(r => r.data);
  }

  async update(complaintId: string | number, data: {
    citizen_contact?: { name: string; phone: string; email?: string };
    description?: string;
    location?: { address: string; ward?: string };
    category_id?: string;
    priority?: string;
    department_id?: string;
  }) {
    return api.put<{ complaint: Complaint }>(`/complaints/${complaintId}`, data).then(r => r.data);
  }

  async delete(id: string | number) {
    return api.delete<{ message: string }>(`/complaints/${id}`).then(r => r.data);
  }

  // Handling Info
  async updateHandlingInfo(complaintId: string | number, data: {
    committee_members?: CommitteeMember[];
    handling_notes?: string;
  }) {
    return api.patch<{ complaint: Complaint }>(`/complaints/${complaintId}/handling`, data).then(r => r.data);
  }

  async addCommitteeMember(complaintId: string | number, member: CommitteeMember) {
    return api.post<{ complaint: Complaint }>(`/complaints/${complaintId}/committee-members`, member).then(r => r.data);
  }

  async removeCommitteeMember(complaintId: string | number, memberIndex: number) {
    return api.delete<{ complaint: Complaint }>(`/complaints/${complaintId}/committee-members/${memberIndex}`).then(r => r.data);
  }

  async updateCommitteeMember(complaintId: string | number, memberIndex: number, member: CommitteeMember) {
    return api.put<{ complaint: Complaint }>(`/complaints/${complaintId}/committee-members/${memberIndex}`, member).then(r => r.data);
  }

  // Categories
  async getCategories() {
    return api.get<{ categories: ComplaintCategory[] }>('/complaints/categories/list').then(r => r.data);
  }

  async createCategory(input: { name: string; description?: string; display_order?: number }) {
    return api.post<{ category: ComplaintCategory }>('/complaints/categories', input).then(r => r.data);
  }

  async updateCategory(id: string, input: { name?: string; description?: string; is_active?: boolean; display_order?: number }) {
    return api.put<{ category: ComplaintCategory }>(`/complaints/categories/${id}`, input).then(r => r.data);
  }

  async deleteCategory(id: string) {
    return api.delete<{ message: string }>(`/complaints/categories/${id}`).then(r => r.data);
  }
}

export const complaintApi = new ComplaintApiService();