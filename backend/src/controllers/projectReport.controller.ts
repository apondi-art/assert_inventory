import { Request, Response } from 'express';
import { ProjectReportService } from '../services/projectReport.service.js';
import { PDFExportUtility } from '../utils/pdfExport.js';
import { ExcelExportUtility } from '../utils/excelExport.js';
import { AnalyticsReportService } from '../services/analyticsReport.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

async function getUserDeptIds(userId: string): Promise<string[]> {
  const db = (await import('../config/db.config.js')).default;
  const staffRows = await db('staff').where({ user_id: userId }).select('department_id');
  return staffRows.map((s: any) => s.department_id);
}

export const ProjectReportController = {
  exportPDF: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const data = await ProjectReportService.getProjectReportData(deptIds);
    
    const buffer = await PDFExportUtility.exportProjects(data, `projects_report_${Date.now()}.pdf`);
    
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="projects_report.pdf"`);
    res.send(buffer);
  }),

  exportExcel: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const data = await ProjectReportService.getProjectReportData(deptIds);
    
    const buffer = await ExcelExportUtility.exportProjects(data, `projects_report_${Date.now()}.xlsx`);
    
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="projects_report.xlsx"`);
    res.send(buffer);
  }),

  exportCSV: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = (req as any).user;
    const deptIds = user.role !== 'admin' ? await getUserDeptIds(user.id) : undefined;
    const data = await ProjectReportService.getProjectReportData(deptIds);
    const csv = AnalyticsReportService.convertToCSV(data);
    
    res.header('Content-Type', 'text/csv');
    res.attachment('projects_report.csv');
    res.send(csv);
  })
};
