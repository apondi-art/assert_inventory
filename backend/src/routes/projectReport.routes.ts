import { Router } from 'express';
import { ProjectReportController } from '../controllers/projectReport.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/export-pdf', authenticate, ProjectReportController.exportPDF);
router.get('/export-excel', authenticate, ProjectReportController.exportExcel);
router.get('/export-csv', authenticate, ProjectReportController.exportCSV);

export default router;
