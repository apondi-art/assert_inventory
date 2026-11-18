import { Request, Response } from 'express';
import { AnalyticsReportService } from '../services/analyticsReport.service.js';
import db from '../config/db.config.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { PDFExportUtility } from '../utils/pdfExport.js';
import { ExcelExportUtility } from '../utils/excelExport.js';

async function getUserDeptIds(userId: string): Promise<string[]> {
  const staffRows = await db('staff').where({ user_id: userId }).select('department_id');
  return staffRows.map((s: any) => s.department_id);
}

export const AnalyticsReportController = {
  downloadFinancialReport: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const data = await AnalyticsReportService.getFinancialReportData(deptIds);
    const csv = AnalyticsReportService.convertToCSV(data);
    res.header('Content-Type', 'text/csv');
    res.attachment('financial_report.csv');
    res.send(csv);
  }),

  downloadProjectProgressReport: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const data = await AnalyticsReportService.getProjectProgressReportData(deptIds);
    const csv = AnalyticsReportService.convertToCSV(data);
    res.header('Content-Type', 'text/csv');
    res.attachment('project_progress_report.csv');
    res.send(csv);
  }),

  downloadProcurementReport: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const data = await AnalyticsReportService.getProcurementReportData(deptIds);
    const csv = AnalyticsReportService.convertToCSV(data);
    res.header('Content-Type', 'text/csv');
    res.attachment('procurement_summary_report.csv');
    res.send(csv);
  }),

  downloadComplaintsReport: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const data = await AnalyticsReportService.getComplaintsReportData(deptIds);
    const csv = AnalyticsReportService.convertToCSV(data);
    res.header('Content-Type', 'text/csv');
    res.attachment('complaints_summary_report.csv');
    res.send(csv);
  }),

  downloadFinancialReportPDF: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const data = await AnalyticsReportService.getFinancialReportData(deptIds);
    const buffer = await PDFExportUtility.exportProjects(data, `financial_report_${Date.now()}.pdf`);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="financial_report.pdf"`);
    res.send(buffer);
  }),

  downloadFinancialReportExcel: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const data = await AnalyticsReportService.getFinancialReportData(deptIds);
    const buffer = await ExcelExportUtility.exportProjects(data, `financial_report_${Date.now()}.xlsx`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="financial_report.xlsx"`);
    res.send(buffer);
  }),

  downloadProjectProgressReportPDF: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const data = await AnalyticsReportService.getProjectProgressReportData(deptIds);
    const buffer = await PDFExportUtility.exportProjects(data, `project_progress_report_${Date.now()}.pdf`);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="project_progress_report.pdf"`);
    res.send(buffer);
  }),

  downloadProjectProgressReportExcel: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const data = await AnalyticsReportService.getProjectProgressReportData(deptIds);
    const buffer = await ExcelExportUtility.exportProjects(data, `project_progress_report_${Date.now()}.xlsx`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="project_progress_report.xlsx"`);
    res.send(buffer);
  }),

  downloadProcurementReportPDF: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const data = await AnalyticsReportService.getProcurementReportData(deptIds);
    const buffer = await PDFExportUtility.exportRequisitions(data, `procurement_report_${Date.now()}.pdf`);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="procurement_report.pdf"`);
    res.send(buffer);
  }),

  downloadProcurementReportExcel: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const data = await AnalyticsReportService.getProcurementReportData(deptIds);
    const buffer = await ExcelExportUtility.exportRequisitions(data, `procurement_report_${Date.now()}.xlsx`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="procurement_report.xlsx"`);
    res.send(buffer);
  }),

  downloadComplaintsReportPDF: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const data = await AnalyticsReportService.getComplaintsReportData(deptIds);
    const buffer = await PDFExportUtility.exportComplaints(data, `complaints_report_${Date.now()}.pdf`);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="complaints_report.pdf"`);
    res.send(buffer);
  }),

  downloadComplaintsReportExcel: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const data = await AnalyticsReportService.getComplaintsReportData(deptIds);
    const buffer = await ExcelExportUtility.exportComplaints(data, `complaints_report_${Date.now()}.xlsx`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="complaints_report.xlsx"`);
    res.send(buffer);
  })
};
