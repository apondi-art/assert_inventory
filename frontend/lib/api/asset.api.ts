import { api } from './base';
import { 
  Asset, 
  AssetDocument, 
  AssetConditionHistory, 
  AssetTransaction, 
  AssetCategory, 
  AssetCondition, 
  AssetVerificationStatus,
  AssetLifecycleStatus,
  AssetTransactionType,
  AssetActivity
} from '../types';

class AssetApiService {
  async list(filters?: {
    dept_id?: string;
    condition?: AssetCondition;
    verification_status?: AssetVerificationStatus;
    category?: AssetCategory;
    status?: AssetLifecycleStatus;
  }) {
    const params = new URLSearchParams();
    if (filters?.dept_id) params.append('dept_id', filters.dept_id);
    if (filters?.condition) params.append('condition', filters.condition);
    if (filters?.verification_status) params.append('verification_status', filters.verification_status);
    if (filters?.category) params.append('category', filters.category);
    if (filters?.status) params.append('status', filters.status);
    const query = params.toString() ? `?${params.toString()}` : '';
    return api.get<{ assets: Asset[] }>(`/assets${query}`).then(r => r.data);
  }

  async getById(id: string) {
    return api.get<{ 
      asset: Asset; 
      documents: AssetDocument[]; 
      conditionHistory: AssetConditionHistory[]; 
      transactions: AssetTransaction[];
      activity: AssetActivity[];
    }>(`/assets/${id}`).then(r => r.data);
  }

  async create(data: {
    name: string;
    category: AssetCategory;
    dept_id: string;
    condition?: AssetCondition;
    metadata?: Record<string, unknown>;
  }) {
    return api.post<{ asset: Asset }>('/assets', data).then(r => r.data);
  }

  async update(id: string, data: {
    name?: string;
    category?: AssetCategory;
    dept_id?: string;
    condition?: AssetCondition;
    status?: AssetLifecycleStatus;
    metadata?: Record<string, unknown>;
  }) {
    return api.put<{ asset: Asset }>(`/assets/${id}`, data).then(r => r.data);
  }

  async deptVerify(id: string) {
    return api.patch<{ asset: Asset }>(`/assets/${id}/dept-verify`).then(r => r.data);
  }

  async adminVerify(id: string) {
    return api.patch<{ asset: Asset }>(`/assets/${id}/verify`).then(r => r.data);
  }

  // Transactions
  async initiateTransaction(assetId: string, data: {
    type: AssetTransactionType;
    to_dept_id?: string;
    reason: string;
    memo_file?: File;
  }) {
    const formData = new FormData();
    formData.append('type', data.type);
    formData.append('reason', data.reason);
    if (data.to_dept_id) formData.append('to_dept_id', data.to_dept_id);
    if (data.memo_file) formData.append('file', data.memo_file); // Backend uploader uses 'file' key

    return api.post<{ transaction: AssetTransaction }>(`/assets/${assetId}/transactions`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data);
  }

  async getPendingTransactions(type?: AssetTransactionType) {
    const query = type ? `?type=${type}` : '';
    return api.get<{ transactions: AssetTransaction[] }>(`/assets/transactions/pending${query}`).then(r => r.data);
  }

  // Fetch in_progress transactions for admin closure queue
  async getInProgressTransactions() {
    return api.get<{ transactions: AssetTransaction[] }>(`/assets/transactions/pending?status=in_progress`).then(r => r.data);
  }

  // Fetch admin_approved non-transfer transactions for ASSET_OFFICER to execute
  async getExecutableTransactions() {
    return api.get<{ transactions: AssetTransaction[] }>(`/assets/transactions/pending?status=admin_approved`).then(r => r.data);
  }

  async adminApproveTransaction(txId: string, notes?: string) {
    return api.patch<{ transaction: AssetTransaction }>(`/assets/transactions/${txId}/admin-approve`, {
      admin_notes: notes,
    }).then(r => r.data);
  }

  async adminRejectTransaction(txId: string, notes: string) {
    return api.patch<{ transaction: AssetTransaction }>(`/assets/transactions/${txId}/admin-reject`, {
      admin_notes: notes,
    }).then(r => r.data);
  }

  async acceptTransaction(txId: string) {
    return api.patch<{ transaction: AssetTransaction }>(`/assets/transactions/${txId}/accept`).then(r => r.data);
  }

  async executeTransaction(txId: string) {
    return api.patch<{ transaction: AssetTransaction }>(`/assets/transactions/${txId}/execute`).then(r => r.data);
  }

  async closeTransaction(txId: string) {
    return api.patch<{ transaction: AssetTransaction }>(`/assets/transactions/${txId}/close`).then(r => r.data);
  }

  async getIncomingTransactions() {
    return api.get<{ transactions: AssetTransaction[] }>('/assets/transactions/incoming').then(r => r.data);
  }

  // Documents
  async uploadDocument(assetId: string, file: File, documentType: string, description?: string) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('document_type', documentType);
    if (description) formData.append('description', description);
    return api.post<{ document: AssetDocument }>(`/assets/${assetId}/documents`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data);
  }

  async deleteDocument(assetId: string, docId: string) {
    return api.delete<{ message: string }>(`/assets/${assetId}/documents/${docId}`).then(r => r.data);
  }
}

export const assetApi = new AssetApiService();
