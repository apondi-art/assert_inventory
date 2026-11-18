import { reportApi, ComplaintFilters } from './api/report.api';

export type ReportType = 
  | 'analytics/financial'
  | 'analytics/projects'
  | 'analytics/requisitions'
  | 'analytics/complaints'
  | 'assets'
  | 'projects'
  | 'complaints';

export type ExportFormat = 'pdf' | 'excel' | 'csv';

export interface DownloadOptions {
  filters?: ComplaintFilters;
}

const downloadBlob = (blob: Blob, filename: string) => {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
  document.body.removeChild(a);
};

const getFilename = (type: ReportType, format: ExportFormat): string => {
  const timestamp = new Date().toISOString().split('T')[0];
  const extensions: Record<ExportFormat, string> = {
    pdf: 'pdf',
    excel: 'xlsx',
    csv: 'csv'
  };
  
  const names: Record<ReportType, string> = {
    'analytics/financial': `financial_report_${timestamp}`,
    'analytics/projects': `project_progress_report_${timestamp}`,
    'analytics/requisitions': `procurement_report_${timestamp}`,
    'analytics/complaints': `complaints_report_${timestamp}`,
    'assets': `assets_report_${timestamp}`,
    'projects': `projects_report_${timestamp}`,
    'complaints': `complaints_report_${timestamp}`,
  };
  
  return `${names[type]}.${extensions[format]}`;
};

const getAnalyticsType = (type: ReportType): 'financial' | 'projects/progress' | 'requisitions/procurement' | 'complaints' => {
  switch (type) {
    case 'analytics/financial': return 'financial';
    case 'analytics/projects': return 'projects/progress';
    case 'analytics/requisitions': return 'requisitions/procurement';
    case 'analytics/complaints': return 'complaints';
    default: return 'financial';
  }
};

export const reportUtils = {
  download: async (reportType: ReportType, format: ExportFormat, options?: DownloadOptions): Promise<void> => {
    let blob: Blob;
    
    if (reportType === 'assets') {
      blob = await reportApi.downloadAssetReport(format);
    } else if (reportType === 'projects') {
      blob = await reportApi.downloadProjectReport(format);
    } else if (reportType === 'complaints') {
      blob = await reportApi.downloadComplaintReport(format, options?.filters);
    } else if (reportType.startsWith('analytics/')) {
      const analyticsType = getAnalyticsType(reportType);
      blob = await reportApi.downloadAnalyticsReport(analyticsType, format);
    } else {
      throw new Error(`Unknown report type: ${reportType}`);
    }
    
    const filename = getFilename(reportType, format);
    downloadBlob(blob, filename);
  },

  preview: async (reportType: ReportType): Promise<void> => {
    let blob: Blob;

    if (reportType === 'assets') {
      blob = await reportApi.downloadAssetReport('pdf');
    } else if (reportType === 'projects') {
      blob = await reportApi.downloadProjectReport('pdf');
    } else if (reportType === 'complaints') {
      blob = await reportApi.downloadComplaintReport('pdf');
    } else if (reportType.startsWith('analytics/')) {
      const analyticsType = getAnalyticsType(reportType);
      blob = await reportApi.downloadAnalyticsReport(analyticsType, 'pdf');
    } else {
      throw new Error(`Unknown report type: ${reportType}`);
    }

    const url = window.URL.createObjectURL(blob);
    window.open(url, '_blank');
    
    // Cleanup after a delay to allow the new tab to load the blob
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  },
  
  downloadAssets: (format: ExportFormat) => reportUtils.download('assets', format),
  previewAssets: () => reportUtils.preview('assets'),
  
  downloadProjects: (format: ExportFormat) => reportUtils.download('projects', format),
  previewProjects: () => reportUtils.preview('projects'),

  downloadComplaints: (format: ExportFormat, filters?: ComplaintFilters) => reportUtils.download('complaints', format, { filters }),
  previewComplaints: () => reportUtils.preview('complaints'),
  
  downloadFinancialReport: (format: ExportFormat) => reportUtils.download('analytics/financial', format),
  downloadProjectProgressReport: (format: ExportFormat) => reportUtils.download('analytics/projects', format),
  downloadProcurementReport: (format: ExportFormat) => reportUtils.download('analytics/requisitions', format),
  downloadAnalyticsComplaintsReport: (format: ExportFormat) => reportUtils.download('analytics/complaints', format),
};
