import { Router } from 'express';
import { AssetController } from '../controllers/asset.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { createUploader } from '../utils/uploader.js';

const router = Router();

// Assets
router.get('/', authenticate, AssetController.list);
router.post('/', authenticate, AssetController.create);
router.get('/:id', authenticate, AssetController.getById);
router.put('/:id', authenticate, AssetController.update);
router.patch('/:id/dept-verify', authenticate, AssetController.deptVerify);
router.patch('/:id/verify', authenticate, AssetController.adminVerify);

// Transactions
router.get('/transactions/pending', authenticate, AssetController.getPendingTransactions);
router.get('/transactions/incoming', authenticate, AssetController.getIncomingTransactions);
router.post('/:id/transactions', authenticate, createUploader('assets'), AssetController.initiateTransaction);
router.patch('/transactions/:txId/admin-approve', authenticate, authorize('admin'), AssetController.adminApproveTransaction);
router.patch('/transactions/:txId/admin-reject', authenticate, authorize('admin'), AssetController.adminRejectTransaction);
router.patch('/transactions/:txId/accept', authenticate, AssetController.acceptTransaction);
router.patch('/transactions/:txId/execute', authenticate, AssetController.executeTransaction);
router.patch('/transactions/:txId/close', authenticate, authorize('admin'), AssetController.closeTransaction);

// Documents
router.post('/:id/documents', authenticate, createUploader('assets'), AssetController.uploadDocument);
router.delete('/:id/documents/:docId', authenticate, AssetController.deleteDocument);

export default router;
