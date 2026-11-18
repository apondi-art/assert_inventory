import { api, BaseApiService } from './base';
import { Requisition, RequisitionAudit } from '../types';

interface UpdateRequisitionData extends Partial<Requisition> {
  edit_reason?: string;
}

class RequisitionApiService extends BaseApiService<Requisition, Partial<Requisition>, UpdateRequisitionData> {
  constructor() { super('/requisitions'); }
  async getAuditTrail(id: string) { return api.get<{ audit: RequisitionAudit[] }>(`/requisitions/${id}/audit`).then(r => r.data); }
  async assignReviewer(id: string, officerId: string) { return api.post<{ requisition: Requisition }>(`/requisitions/${id}/assign-reviewer`, { officer_id: officerId }).then(r => r.data); }
  async submit(id: string) { return api.post<{ requisition: Requisition }>(`/requisitions/${id}/submit`, {}).then(r => r.data); }
  async review(id: string, reason: string) { return api.post<{ requisition: Requisition }>(`/requisitions/${id}/review`, { reason }).then(r => r.data); }
  async rejectReview(id: string, reason: string) { return api.post<{ requisition: Requisition }>(`/requisitions/${id}/reject-review`, { reason }).then(r => r.data); }
  async approve(id: string, reason: string) { return api.post<{ requisition: Requisition }>(`/requisitions/${id}/approve`, { reason }).then(r => r.data); }
  async reject(id: string, reason: string) { return api.post<{ requisition: Requisition }>(`/requisitions/${id}/reject`, { reason }).then(r => r.data); }
  async startImplementation(id: string) { return api.post<{ requisition: Requisition }>(`/requisitions/${id}/implementation`).then(r => r.data); }
  async financeAction(id: string, action: 'submit_for_approval' | 'reject' | 'mark_complete', reason: string, files?: string) { return api.post<{ requisition: Requisition }>(`/requisitions/${id}/finance-action`, { action, reason, files }).then(r => r.data); }
}
export const requisitionApi = new RequisitionApiService();
