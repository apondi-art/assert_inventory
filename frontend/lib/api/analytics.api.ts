import { api } from './base';

export const analyticsApi = {
  getOverview: async () => api.get('/analytics/overview').then(r => r.data),
  getProjects: async () => api.get('/analytics/projects').then(r => r.data),
  getRequisitions: async () => api.get('/analytics/requisitions').then(r => r.data),
  getPayments: async () => api.get('/analytics/payments').then(r => r.data),
  getComplaints: async () => api.get('/analytics/complaints').then(r => r.data),
  getAssets:    async () => api.get('/analytics/assets').then(r => r.data),
  downloadFinancialReport: async () => api.get('/reports/analytics/financial', { responseType: 'blob' }).then(r => r.data),
  downloadProgressReport: async () => api.get('/reports/analytics/projects/progress', { responseType: 'blob' }).then(r => r.data),
  downloadProcurementReport: async () => api.get('/reports/analytics/requisitions/procurement', { responseType: 'blob' }).then(r => r.data),
  downloadComplaintsReport: async () => api.get('/reports/analytics/complaints', { responseType: 'blob' }).then(r => r.data),
};
