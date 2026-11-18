# Report Utility Implementation Guide

## Overview

This document describes the implementation of a unified report utility system for KatIMS that provides consistent report generation, viewing, and downloading capabilities across all pages that support these actions.

## Architecture

### Backend

The backend follows a service-oriented architecture with:
- **Routes**: Handle HTTP requests and map to controllers
- **Controllers**: Contain business logic and handle request/response
- **Services**: Handle data fetching and transformation

### Frontend

The frontend uses a utility-based approach:
- **API Layer**: Centralized API calls in `lib/api/`
- **Utility Functions**: Reusable functions in `lib/reportUtils.ts`

---

## Backend Implementation

### New Files Created

| File | Purpose |
|------|---------|
| `backend/src/routes/assetReport.routes.ts` | Asset report export endpoints |
| `backend/src/controllers/assetReport.controller.ts` | Asset report controller |
| `backend/src/services/assetReport.service.ts` | Asset data fetching |
| `backend/src/routes/projectReport.routes.ts` | Project report export endpoints |
| `backend/src/controllers/projectReport.controller.ts` | Project report controller |
| `backend/src/services/projectReport.service.ts` | Project data fetching |
| `backend/src/routes/complaintReport.routes.ts` | Complaint report export endpoints |
| `backend/src/controllers/complaintReport.controller.ts` | Complaint report controller |
| `backend/src/services/complaintReport.service.ts` | Complaint data fetching |

### API Endpoints

#### Asset Reports

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/reports/assets/export-pdf` | GET | Export all assets as PDF |
| `/api/reports/assets/export-excel` | GET | Export all assets as Excel |
| `/api/reports/assets/export-csv` | GET | Export all assets as CSV |

#### Project Reports

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/reports/projects/export-pdf` | GET | Export all projects as PDF |
| `/api/reports/projects/export-excel` | GET | Export all projects as Excel |
| `/api/reports/projects/export-csv` | GET | Export all projects as CSV |

#### Complaint Reports

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/reports/complaints/export-pdf` | GET | Export all complaints as PDF |
| `/api/reports/complaints/export-excel` | GET | Export all complaints as Excel |
| `/api/reports/complaints/export-csv` | GET | Export all complaints as CSV |

#### Analytics Reports (Extended)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/reports/analytics/financial/export-pdf` | GET | Financial report PDF |
| `/api/reports/analytics/financial/export-excel` | GET | Financial report Excel |
| `/api/reports/analytics/projects/progress/export-pdf` | GET | Project progress PDF |
| `/api/reports/analytics/projects/progress/export-excel` | GET | Project progress Excel |
| `/api/reports/analytics/requisitions/procurement/export-pdf` | GET | Procurement report PDF |
| `/api/reports/analytics/requisitions/procurement/export-excel` | GET | Procurement report Excel |
| `/api/reports/analytics/complaints/export-pdf` | GET | Complaints report PDF |
| `/api/reports/analytics/complaints/export-excel` | GET | Complaints report Excel |

### Reused Utilities

The implementation reuses existing backend utilities:
- `backend/src/utils/pdfExport.ts` - PDF generation using pdfkit
- `backend/src/utils/excelExport.ts` - Excel generation using exceljs
- `backend/src/services/analyticsReport.service.ts` - CSV conversion

---

## Frontend Implementation

### New Files

#### `frontend/lib/api/report.api.ts`

Centralized API calls for report generation:

```typescript
import { api } from './base';

export const reportApi = {
  downloadAssetReport: async (format: 'pdf' | 'excel' | 'csv') => 
    api.get(`/reports/assets/export-${format}`, { responseType: 'blob' }).then(r => r.data),
  
  downloadProjectReport: async (format: 'pdf' | 'excel' | 'csv') =>
    api.get(`/reports/projects/export-${format}`, { responseType: 'blob' }).then(r => r.data),
  
  downloadComplaintReport: async (format: 'pdf' | 'excel' | 'csv') =>
    api.get(`/reports/complaints/export-${format}`, { responseType: 'blob' }).then(r => r.data),
  
  downloadAnalyticsReport: async (type: string, format: 'pdf' | 'excel' | 'csv') =>
    api.get(`/reports/analytics/${type}/export-${format}`, { responseType: 'blob' }).then(r => r.data),
};
```

#### `frontend/lib/reportUtils.ts`

Reusable utility functions for report operations:

```typescript
import { reportApi } from './api/report.api';

export type ReportType = 
  | 'analytics/financial'
  | 'analytics/projects'
  | 'analytics/requisitions'
  | 'analytics/complaints'
  | 'assets'
  | 'projects'
  | 'complaints';

export type ExportFormat = 'pdf' | 'excel' | 'csv';

export const reportUtils = {
  // Main download function
  download: async (reportType: ReportType, format: ExportFormat): Promise<void>
  
  // Convenience methods
  downloadAssets: (format: ExportFormat) => void
  downloadProjects: (format: ExportFormat) => void
  downloadComplaints: (format: ExportFormat) => void
  downloadFinancialReport: (format: ExportFormat) => void
  downloadProjectProgressReport: (format: ExportFormat) => void
  downloadProcurementReport: (format: ExportFormat) => void
  downloadAnalyticsComplaintsReport: (format: ExportFormat) => void
};
```

### Modified Pages

| Page | Changes |
|------|---------|
| `frontend/app/dashboard/admin/assets/page.tsx` | Added PDF/Excel/CSV export buttons |
| `frontend/app/dashboard/admin/projects/page.tsx` | Added PDF/Excel/CSV export buttons |
| `frontend/app/dashboard/admin/complaints/page.tsx` | Added PDF/Excel/CSV export buttons |

---

## Usage Examples

### Basic Usage

```typescript
import { reportUtils } from '@/lib/reportUtils';

// Download asset report as PDF
await reportUtils.downloadAssets('pdf');

// Download project report as Excel
await reportUtils.downloadProjects('excel');

// Download complaint report as CSV
await reportUtils.downloadComplaints('csv');

// Download analytics reports
await reportUtils.downloadFinancialReport('pdf');
await reportUtils.downloadProjectProgressReport('excel');
await reportUtils.downloadProcurementReport('csv');
await reportUtils.downloadAnalyticsComplaintsReport('pdf');
```

### Advanced Usage

```typescript
import { reportUtils, ReportType, ExportFormat } from '@/lib/reportUtils';

// Using the main download function with any report type
const reportType: ReportType = 'assets';
const format: ExportFormat = 'pdf';

await reportUtils.download(reportType, format);
```

---

## Security

All report endpoints are protected by authentication:

```typescript
import { authenticate } from '../middleware/auth.middleware.js';

router.get('/export-pdf', authenticate, Controller.exportPDF);
```

Department-level access control is implemented:
- Admins can access all reports
- Department heads can only access reports for their department

---

## Adding Reports to New Pages

To add report functionality to a new page:

1. **Import the utility**:
   ```typescript
   import { reportUtils } from '@/lib/reportUtils';
   ```

2. **Add export buttons**:
   ```typescript
   <Button variant="outline" onClick={() => reportUtils.downloadAssets('pdf')}>
     <Download className="h-4 w-4 mr-2" />
     PDF
   </Button>
   <Button variant="outline" onClick={() => reportUtils.downloadAssets('excel')}>
     <Download className="h-4 w-4 mr-2" />
     Excel
   </Button>
   <Button variant="outline" onClick={() => reportUtils.downloadAssets('csv')}>
     <Download className="h-4 w-4 mr-2" />
     CSV
   </Button>
   ```

3. **For new report types**:
   - Create backend route, controller, and service
   - Add API method to `report.api.ts`
   - Add type and convenience method to `reportUtils.ts`

---

## Future Enhancements

Potential improvements for the report utility:

1. **Filtering** - Add query parameters for date range, department, status filters
2. **Scheduling** - Add ability to schedule automated reports
3. **Email** - Add option to email reports instead of downloading
4. **Templates** - Add custom report templates
5. **History** - Track report generation history

---

## Files Modified

### Backend

- `backend/src/routes/analyticsReport.routes.ts` - Added PDF/Excel endpoints
- `backend/src/controllers/analyticsReport.controller.ts` - Added export methods
- `backend/src/index.ts` - Registered new routes

### Frontend

- `frontend/lib/reportUtils.ts` - New utility file
- `frontend/lib/api/report.api.ts` - New API file
- `frontend/app/dashboard/admin/assets/page.tsx` - Added export buttons
- `frontend/app/dashboard/admin/projects/page.tsx` - Added export buttons
- `frontend/app/dashboard/admin/complaints/page.tsx` - Added export buttons
