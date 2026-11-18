import { Router } from 'express';
import { ComplaintReportController } from '../controllers/complaintReport.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/export-pdf', authenticate, ComplaintReportController.exportPDF);
router.get('/export-excel', authenticate, ComplaintReportController.exportExcel);
router.get('/export-csv', authenticate, ComplaintReportController.exportCSV);

export default router;
