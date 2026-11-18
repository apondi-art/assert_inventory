import { Router } from 'express';
import { AnalyticsReportController } from '../controllers/analyticsReport.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/financial', authenticate, AnalyticsReportController.downloadFinancialReport);
router.get('/financial/export-pdf', authenticate, AnalyticsReportController.downloadFinancialReportPDF);
router.get('/financial/export-excel', authenticate, AnalyticsReportController.downloadFinancialReportExcel);
router.get('/projects/progress', authenticate, AnalyticsReportController.downloadProjectProgressReport);
router.get('/projects/progress/export-pdf', authenticate, AnalyticsReportController.downloadProjectProgressReportPDF);
router.get('/projects/progress/export-excel', authenticate, AnalyticsReportController.downloadProjectProgressReportExcel);
router.get('/requisitions/procurement', authenticate, AnalyticsReportController.downloadProcurementReport);
router.get('/requisitions/procurement/export-pdf', authenticate, AnalyticsReportController.downloadProcurementReportPDF);
router.get('/requisitions/procurement/export-excel', authenticate, AnalyticsReportController.downloadProcurementReportExcel);
router.get('/complaints', authenticate, AnalyticsReportController.downloadComplaintsReport);
router.get('/complaints/export-pdf', authenticate, AnalyticsReportController.downloadComplaintsReportPDF);
router.get('/complaints/export-excel', authenticate, AnalyticsReportController.downloadComplaintsReportExcel);

export default router;
