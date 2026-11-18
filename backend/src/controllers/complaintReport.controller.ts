import { Request, Response } from 'express';
import { ComplaintReportService } from '../services/complaintReport.service.js';
import { PDFExportUtility } from '../utils/pdfExport.js';
import { ExcelExportUtility } from '../utils/excelExport.js';
import { AnalyticsReportService } from '../services/analyticsReport.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

async function getUserDeptIds(userId: string): Promise<string[]> {
  const db = (await import('../config/db.config.js')).default;
  const staffRows = await db('staff').where({ user_id: userId }).select('department_id');
  return staffRows.map((s: any) => s.department_id);
}

export const ComplaintReportController = {
  exportPDF: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const filters = {
      status: req.query.status as string | undefined,
      category_id: req.query.category_id as string | undefined,
      department_id: req.query.department_id as string | undefined,
      assigned_to_officer_id: req.query.complaint_officer_id as string | undefined,
    };
    const data = await ComplaintReportService.getComplaintReportData(deptIds, filters);
    
    const buffer = await PDFExportUtility.exportComplaints(data, `complaints_report_${Date.now()}.pdf`);
    
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="complaints_report.pdf"`);
    res.send(buffer);
  }),

  exportExcel: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const filters = {
      status: req.query.status as string | undefined,
      category_id: req.query.category_id as string | undefined,
      department_id: req.query.department_id as string | undefined,
      assigned_to_officer_id: req.query.complaint_officer_id as string | undefined,
    };
    const data = await ComplaintReportService.getComplaintReportData(deptIds, filters);
    
    const buffer = await ExcelExportUtility.exportComplaints(data, `complaints_report_${Date.now()}.xlsx`);
    
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="complaints_report.xlsx"`);
    res.send(buffer);
  }),

  exportCSV: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const filters = {
      status: req.query.status as string | undefined,
      category_id: req.query.category_id as string | undefined,
      department_id: req.query.department_id as string | undefined,
      assigned_to_officer_id: req.query.complaint_officer_id as string | undefined,
    };
    const data = await ComplaintReportService.getComplaintReportData(deptIds, filters);
    const csv = AnalyticsReportService.convertToCSV(data);
    
    res.header('Content-Type', 'text/csv');
    res.attachment('complaints_report.csv');
    res.send(csv);
  })
};
