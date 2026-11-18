import { api } from './base';
import { Project, ProjectDocument, ProjectActivity, ProjectStatus, ProjectDocumentType, ProjectReport, ReportType, ProjectNote, NoteType, ProjectPayment, PaymentType, PaymentMethod, PaymentDocument, PaymentDocumentType, Milestone } from '../types';

class ProjectApiService {
  async list(params?: Record<string, unknown>) { return api.get<{ projects: Project[] }>('/projects', { params }).then(r => r.data); }
  async getById(id: string) { return api.get<{ project: Project; documents: ProjectDocument[] }>(`/projects/${id}`).then(r => r.data); }
  async create(data: Partial<Project>) { return api.post<{ project: Project }>('/projects', data).then(r => r.data); }
  async update(id: string, data: Partial<Project>) { return api.put<{ project: Project }>(`/projects/${id}`, data).then(r => r.data); }
  // DELETION DISABLED: Projects cannot be deleted, only completed and archived after 1 year
  // async delete(id: string) { return api.delete<{ message: string }>(`/projects/${id}`).then(r => r.data); }
  async updateStatus(id: string, status: ProjectStatus, reason?: string, files?: File[]) {
    const formData = new FormData();
    formData.append('status', status);
    if (reason) formData.append('reason', reason);
    files?.forEach(file => formData.append('files', file));
    return api.put<{ project: Project }>(`/projects/${id}/status`, formData, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data);
  }
  async getActivity(id: string) { return api.get<{ activities: ProjectActivity[] }>(`/projects/${id}/activity`).then(r => r.data); }
  async getDocuments(id: string) { return api.get<{ documents: ProjectDocument[] }>(`/projects/${id}/documents`).then(r => r.data); }
  async uploadDocument(projectId: string, file: File, documentType: ProjectDocumentType, description?: string) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('document_type', documentType);
    if (description) formData.append('description', description);
    return api.post<{ document: ProjectDocument }>(`/projects/${projectId}/documents`, formData, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data);
  }
  async deleteDocument(projectId: string, documentId: string) { return api.delete<{ message: string }>(`/projects/${projectId}/documents/${documentId}`).then(r => r.data); }
  async getByRequisitionId(requisitionId: string) { return api.get<{ project: Project }>(`/projects/requisition/${requisitionId}`).then(r => r.data); }
  // Completion approval workflow
  async completeProject(id: string, notes?: string) {
    return api.post<{ project: Project }>(`/projects/${id}/complete`, { notes }).then(r => r.data);
  }
  async approveCompletion(id: string) {
    return api.post<{ project: Project }>(`/projects/${id}/approve-completion`).then(r => r.data);
  }
  async rejectCompletion(id: string, reason: string) {
    return api.post<{ project: Project }>(`/projects/${id}/reject-completion`, { reason }).then(r => r.data);
  }

}
export const projectApi = new ProjectApiService();

class ReportApiService {
  async getByProjectId(projectId: string) { return api.get<{ reports: ProjectReport[] }>(`/projects/${projectId}/reports`).then(r => r.data); }
  async getById(projectId: string, id: string) { return api.get<{ report: ProjectReport }>(`/projects/${projectId}/reports/${id}`).then(r => r.data); }
  async create(projectId: string, input: { report_type: ReportType; title: string; content: string; report_date: string; implementation_id?: string }) { return api.post<{ report: ProjectReport }>(`/projects/${projectId}/reports`, input).then(r => r.data); }
  async update(projectId: string, id: string, input: { report_type?: ReportType; title?: string; content?: string; report_date?: string; implementation_id?: string | null }) { return api.put<{ report: ProjectReport }>(`/projects/${projectId}/reports/${id}`, input).then(r => r.data); }
  async delete(projectId: string, id: string) { return api.delete<{ message: string }>(`/projects/${projectId}/reports/${id}`).then(r => r.data); }
}
export const reportApi = new ReportApiService();

class NoteApiService {
  async getByProjectId(projectId: string) { return api.get<{ notes: ProjectNote[] }>(`/projects/${projectId}/notes`).then(r => r.data); }
  async create(projectId: string, input: { note_type: NoteType; content: string }) { return api.post<{ note: ProjectNote }>(`/projects/${projectId}/notes`, input).then(r => r.data); }
  async update(projectId: string, id: string, input: { note_type?: NoteType; content?: string }) { return api.put<{ note: ProjectNote }>(`/projects/${projectId}/notes/${id}`, input).then(r => r.data); }
  async delete(projectId: string, id: string) { return api.delete<{ message: string }>(`/projects/${projectId}/notes/${id}`).then(r => r.data); }
}
export const noteApi = new NoteApiService();

class PaymentApiService {
  async getPendingActions() { return api.get<{ payments: (ProjectPayment & { project_title: string; project_number: string })[] }>('/payments/pending-actions').then(r => r.data); }
  async getByProjectId(projectId: string) { return api.get<{ payments: ProjectPayment[] }>(`/projects/${projectId}/payments`).then(r => r.data); }
  async getById(projectId: string, id: string) { return api.get<{ payment: ProjectPayment; documents: PaymentDocument[] }>(`/projects/${projectId}/payments/${id}`).then(r => r.data); }
  async create(projectId: string, input: { payment_type: PaymentType; description?: string; amount: number; authorized_by?: string; payment_date?: string; payment_method?: PaymentMethod; milestone_id?: string }) { return api.post<{ payment: ProjectPayment }>(`/projects/${projectId}/payments`, input).then(r => r.data); }
  async update(projectId: string, id: string, input: { payment_type?: PaymentType; description?: string | null; amount?: number; authorized_by?: string | null; payment_date?: string | null; payment_method?: PaymentMethod | null; milestone_id?: string | null }) { return api.put<{ payment: ProjectPayment }>(`/projects/${projectId}/payments/${id}`, input).then(r => r.data); }
  async confirmPayment(projectId: string, id: string, notes: string) { return api.post<{ payment: ProjectPayment }>(`/projects/${projectId}/payments/${id}/confirm`, { notes }).then(r => r.data); }
  async approvePayment(projectId: string, id: string, notes: string) { return api.post<{ payment: ProjectPayment }>(`/projects/${projectId}/payments/${id}/approve`, { notes }).then(r => r.data); }
  async requestMarkPaid(projectId: string, id: string, paymentDate: string, paymentMethod: PaymentMethod, file?: File) {
    const formData = new FormData();
    formData.append('payment_date', paymentDate);
    formData.append('payment_method', paymentMethod);
    if (file) formData.append('file', file);
    return api.post<{ payment: ProjectPayment }>(`/projects/${projectId}/payments/${id}/request-paid`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data);
  }
  async adminMarkPaid(projectId: string, id: string, paymentDate: string, paymentMethod: PaymentMethod, notes: string) { return api.post<{ payment: ProjectPayment }>(`/projects/${projectId}/payments/${id}/mark-paid`, { payment_date: paymentDate, payment_method: paymentMethod, notes }).then(r => r.data); }
  async markPaid(projectId: string, id: string, paymentDate: string, paymentMethod: PaymentMethod) { return api.post<{ payment: ProjectPayment }>(`/projects/${projectId}/payments/${id}/pay`, { payment_date: paymentDate, payment_method: paymentMethod }).then(r => r.data); }
  async cancel(projectId: string, id: string) { return api.post<{ payment: ProjectPayment }>(`/projects/${projectId}/payments/${id}/cancel`).then(r => r.data); }
  async delete(projectId: string, id: string) { return api.delete<{ message: string }>(`/projects/${projectId}/payments/${id}`).then(r => r.data); }
  async uploadDocument(projectId: string, paymentId: string, file: File, documentType: PaymentDocumentType) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('document_type', documentType);
    return api.post<{ document: PaymentDocument }>(`/projects/${projectId}/payments/${paymentId}/documents`, formData, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data);
  }
  async getDocuments(projectId: string, paymentId: string) { return api.get<{ documents: PaymentDocument[] }>(`/projects/${projectId}/payments/${paymentId}/documents`).then(r => r.data); }
  async deleteDocument(projectId: string, paymentId: string, docId: string) { return api.delete<{ message: string }>(`/projects/${projectId}/payments/${paymentId}/documents/${docId}`).then(r => r.data); }
}
export const paymentApi = new PaymentApiService();

class MilestoneApiService {
  async getByProjectId(projectId: string) { return api.get<{ milestones: Milestone[] }>(`/projects/${projectId}/milestones`).then(r => r.data); }
  async create(projectId: string, input: { title: string; description?: string; due_date?: string; assigned_to?: string; files?: File[] }) {
    const form = new FormData();
    form.append('title', input.title);
    if (input.description) form.append('description', input.description);
    if (input.due_date) form.append('due_date', input.due_date);
    if (input.assigned_to) form.append('assigned_to', input.assigned_to);
    input.files?.forEach(f => form.append('files', f));
    return api.post<{ milestone: Milestone }>(`/projects/${projectId}/milestones`, form, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data);
  }
  async update(projectId: string, id: string, input: { title?: string; description?: string | null; due_date?: string | null; assigned_to?: string | null }) { return api.put<{ milestone: Milestone }>(`/projects/${projectId}/milestones/${id}`, input).then(r => r.data); }
  async start(projectId: string, id: string, input: { notes?: string; files?: File[] }) {
    const form = new FormData();
    if (input.notes) form.append('notes', input.notes);
    input.files?.forEach(f => form.append('files', f));
    return api.post<{ milestone: Milestone }>(`/projects/${projectId}/milestones/${id}/start`, form, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data);
  }
  async complete(projectId: string, id: string, input: { notes?: string; files?: File[] }) {
    const form = new FormData();
    if (input.notes) form.append('notes', input.notes);
    input.files?.forEach(f => form.append('files', f));
    return api.post<{ milestone: Milestone }>(`/projects/${projectId}/milestones/${id}/complete`, form, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data);
  }
  async delete(projectId: string, id: string) { return api.delete<{ message: string }>(`/projects/${projectId}/milestones/${id}`).then(r => r.data); }
}
export const milestoneApi = new MilestoneApiService();
