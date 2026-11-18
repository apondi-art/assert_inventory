import { api } from './base';

export interface ComplaintFilters {
  status?: string;
  category_id?: string;
  department_id?: string;
  complaint_officer_id?: string;
}

export const reportApi = {
  downloadAssetReport: async (format: 'pdf' | 'excel' | 'csv') => 
    api.get(`/reports/assets/export-${format}`, { responseType: 'blob' }).then(r => r.data),
  
  downloadProjectReport: async (format: 'pdf' | 'excel' | 'csv') =>
    api.get(`/reports/projects/export-${format}`, { responseType: 'blob' }).then(r => r.data),
  
  downloadComplaintReport: async (format: 'pdf' | 'excel' | 'csv', filters?: ComplaintFilters) =>
    api.get(`/reports/complaints/export-${format}`, { 
      responseType: 'blob',
      params: filters
    }).then(r => r.data),
  
  downloadAnalyticsReport: async (type: 'financial' | 'projects/progress' | 'requisitions/procurement' | 'complaints', format: 'pdf' | 'excel' | 'csv') =>
    api.get(`/reports/analytics/${type}/export-${format}`, { responseType: 'blob' }).then(r => r.data),
};
