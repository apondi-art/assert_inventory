import { Router } from 'express';
import { AssetReportController } from '../controllers/assetReport.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/export-pdf', authenticate, AssetReportController.exportPDF);
router.get('/export-excel', authenticate, AssetReportController.exportExcel);
router.get('/export-csv', authenticate, AssetReportController.exportCSV);

export default router;
