const API_URL = process.env.NEXT_PUBLIC_API_URL || '/api';

export const fileApi = {
  getProjectFileUrl: (projectId: string, filename: string) => `${API_URL}/files/projects/${projectId}/${filename}`,
  getMilestoneFileUrl: (projectId: string, filename: string) => `${API_URL}/files/projects/${projectId}/milestones/${filename}`,
  getPaymentFileUrl: (paymentId: string, filename: string) => `${API_URL}/files/payments/${paymentId}/${filename}`,
  getComplaintFileUrl: (complaintId: string, filename: string) => `${API_URL}/files/complaints/${complaintId}/${filename}`,
  getAssetFileUrl: (assetId: string, filename: string) => `${API_URL}/files/assets/${assetId}/${filename}`,
};
