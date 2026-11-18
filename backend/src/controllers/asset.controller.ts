import { Response } from 'express';
import Joi from 'joi';
import { AssetModel } from '../models/Asset.js';
import { getStringParam } from '../utils/asyncHandler.js';
import db from '../config/db.config.js';
import { NotificationService } from '../services/notification.service.js';
import { AuthRequest } from '../middleware/auth.middleware.js';

const createAssetSchema = Joi.object({
  name: Joi.string().required().min(2),
  category: Joi.string().valid('Land', 'Vehicle', 'Building', 'Equipment', 'Furniture', 'Other').required(),
  dept_id: Joi.string().uuid().required(),
  condition: Joi.string().valid('good', 'fair', 'poor', 'condemned').optional(),
  status: Joi.string().valid('active', 'disposed', 'retired', 'maintenance').optional(),
  metadata: Joi.object().optional(),
});

const updateAssetSchema = Joi.object({
  name: Joi.string().min(2).optional(),
  category: Joi.string().valid('Land', 'Vehicle', 'Building', 'Equipment', 'Furniture', 'Other').optional(),
  dept_id: Joi.string().uuid().optional(),
  condition: Joi.string().valid('good', 'fair', 'poor', 'condemned').optional(),
  status: Joi.string().valid('active', 'disposed', 'retired', 'maintenance').optional(),
  metadata: Joi.object().optional(),
});

const transactionSchema = Joi.object({
  type: Joi.string().valid('transfer', 'disposal', 'lease', 'retirement').required(),
  to_dept_id: Joi.string().uuid().when('type', { is: 'transfer', then: Joi.required(), otherwise: Joi.optional() }),
  reason: Joi.string().required(), // Mandatory memos requirement (Issue #57)
  memo_file_path: Joi.string().optional(),
});

// Returns the primary department ID for a given user ID, or null
async function getUserDeptId(userId: string): Promise<string | null> {
  const staffRecord = await db('staff')
    .where({ user_id: userId })
    .orderBy('is_head', 'desc')
    .first();
  return staffRecord?.department_id || null;
}

export const AssetController = {
  async list(req: AuthRequest, res: Response) {
    try {
      const user = req.user;
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      const { condition, verification_status, category, dept_id, status } = req.query;

      const filters: any = {};
      if (condition) filters.condition = condition as string;
      if (verification_status) filters.verification_status = verification_status as string;
      if (category) filters.category = category as string;
      if (dept_id) filters.dept_id = dept_id as string;
      if (status) filters.status = status as string;

      const isAdmin = user.role === 'admin';
      const isAssetOfficer = user.staffRoles?.includes('ASSET_OFFICER');

      // dept_head sees only their own department's assets
      if (!isAdmin && !isAssetOfficer) {
        const userDeptId = await getUserDeptId(user.id);
        if (userDeptId) {
          filters.dept_id = userDeptId;
        }
      }

      const assets = await AssetModel.findAll(filters);
      res.json({ assets });
    } catch (err: any) {
      console.error('List assets error:', err);
      res.status(500).json({ error: err.message });
    }
  },

  async getById(req: AuthRequest, res: Response) {
    try {
      const id = getStringParam(req.params.id);
      const asset = await AssetModel.findById(id);
      if (!asset) {
        return res.status(404).json({ error: 'Asset not found' });
      }

      const user = req.user;
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      const isAdmin = user.role === 'admin';
      const isAssetOfficer = user.staffRoles?.includes('ASSET_OFFICER');

      // dept_head can only view their own department's assets
      if (!isAdmin && !isAssetOfficer) {
        const userDeptId = await getUserDeptId(user.id);
        if (asset.dept_id !== userDeptId) {
          return res.status(403).json({ error: 'Access denied' });
        }
      }

      const [documents, conditionHistory, transactions, activity] = await Promise.all([
        AssetModel.findDocumentsByAssetId(id),
        AssetModel.findConditionHistoryByAssetId(id),
        AssetModel.findTransactionsByAssetId(id),
        AssetModel.findActivityByAssetId(id),
      ]);

      res.json({ asset, documents, conditionHistory, transactions, activity });
    } catch (err: any) {
      console.error('Get asset error:', err);
      res.status(500).json({ error: err.message });
    }
  },

  async create(req: AuthRequest, res: Response) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const isAssetOfficer = user.staffRoles?.includes('ASSET_OFFICER');
      if (!isAssetOfficer) {
        return res.status(403).json({ error: 'Only Asset Officers can register assets' });
      }

      const { error, value } = createAssetSchema.validate(req.body);
      if (error) {
        return res.status(400).json({ error: error.details[0].message });
      }

      const asset_number = await AssetModel.getNextAssetNumber();
      const asset = await db.transaction(async (trx) => {
        const asset = await AssetModel.create({
          ...value,
          asset_number,
          created_by: user.id,
        }, trx);

        await AssetModel.logActivity({
          asset_id: asset.id,
          action: 'registration',
          description: `Asset ${asset.asset_number} registered in system`,
          performed_by: user.id,
        }, trx);

        return asset;
      });

      // Notify dept head and admins about new asset registration
      NotificationService.onAssetRegistered({
        id: asset.id,
        asset_number: asset.asset_number,
        name: asset.name,
        dept_id: asset.dept_id || '',
        created_by: user.id,
      }).catch(console.error);

      res.status(201).json({ asset });
    } catch (err: any) {
      console.error('Create asset error:', err);
      res.status(400).json({ error: err.message });
    }
  },

  async update(req: AuthRequest, res: Response) {
    try {
      const id = getStringParam(req.params.id);
      const user = req.user;
      if (!user) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const asset = await AssetModel.findById(id);
      if (!asset) {
        return res.status(404).json({ error: 'Asset not found' });
      }

      const isAssetOfficer = user.staffRoles?.includes('ASSET_OFFICER');
      if (!isAssetOfficer) {
        return res.status(403).json({ error: 'Only Asset Officers can edit assets' });
      }

      const { error, value } = updateAssetSchema.validate(req.body);
      if (error) {
        return res.status(400).json({ error: error.details[0].message });
      }

      const oldCondition = asset.condition;
      const updated = await AssetModel.updateWithUser(id, value, user.id);

      // Notify if condition changed
      if (updated && value.condition && value.condition !== oldCondition) {
        NotificationService.onAssetConditionChanged({
          id: updated.id,
          asset_number: updated.asset_number,
          name: updated.name,
          dept_id: updated.dept_id || '',
          condition: updated.condition || '',
        }, oldCondition).catch(console.error);
      }

      res.json({ asset: updated });
    } catch (err: any) {
      console.error('Update asset error:', err);
      res.status(400).json({ error: err.message });
    }
  },

  async deptVerify(req: AuthRequest, res: Response) {
    try {
      const id = getStringParam(req.params.id);
      const user = req.user;
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      const asset = await AssetModel.findById(id);
      if (!asset) return res.status(404).json({ error: 'Asset not found' });

      if (asset.verification_status !== 'pending') {
        return res.status(400).json({ error: 'Asset must be in pending status to dept-verify' });
      }

      if (user.role !== 'admin') {
        const userDeptId = await getUserDeptId(user.id);
        if (!userDeptId || userDeptId !== asset.dept_id) {
          return res.status(403).json({ error: 'You can only confirm custody of assets in your own department' });
        }
      }

      const [updated] = await db('assets')
        .where({ id })
        .update({
          verification_status: 'dept_verified',
          dept_verified_by: user.id,
          dept_verified_at: new Date(),
          updated_at: new Date(),
        })
        .returning('*');

      if (updated) {
        // Notify asset officers and admins about dept verification
        NotificationService.onAssetDeptVerified({
          id: updated.id,
          asset_number: updated.asset_number,
          name: updated.name,
          dept_id: updated.dept_id || '',
        }).catch(console.error);
      }

      res.json({ asset: updated });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  },

  async adminVerify(req: AuthRequest, res: Response) {
    try {
      const id = getStringParam(req.params.id);
      const user = req.user;
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      const isAssetOfficer = user.staffRoles?.includes('ASSET_OFFICER') || user.role === 'admin';
      if (!isAssetOfficer) return res.status(403).json({ error: 'Unauthorized' });

      const asset = await AssetModel.findById(id);
      if (!asset) return res.status(404).json({ error: 'Asset not found' });
      if (asset.verification_status !== 'dept_verified') {
        return res.status(400).json({ error: 'Asset must be dept-verified before final verification' });
      }

      const [updated] = await db('assets')
        .where({ id })
        .update({
          verification_status: 'verified',
          admin_verified_by: user.id,
          admin_verified_at: new Date(),
          updated_at: new Date(),
        })
        .returning('*');

      if (updated) {
        // Notify dept head and creator about full verification
        NotificationService.onAssetAdminVerified({
          id: updated.id,
          asset_number: updated.asset_number,
          name: updated.name,
          dept_id: updated.dept_id || '',
          created_by: updated.created_by || '',
        }).catch(console.error);
      }

      res.json({ asset: updated });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  },

  // Generic Transaction Methods
  async initiateTransaction(req: AuthRequest, res: Response) {
    try {
      const assetId = getStringParam(req.params.id);
      const user = req.user;
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      const asset = await AssetModel.findById(assetId);
      if (!asset) return res.status(404).json({ error: 'Asset not found' });

      // Only ASSET_OFFICER can initiate transactions
      const isAssetOfficer = user.staffRoles?.includes('ASSET_OFFICER');
      if (!isAssetOfficer) {
        return res.status(403).json({ error: 'Only Asset Officers can initiate transactions' });
      }

      // Check if there is already a transaction in progress
      const hasPending = await AssetModel.hasPendingTransaction(assetId);
      if (hasPending) {
        return res.status(400).json({ error: 'There is already a transaction in progress for this asset' });
      }

      const { error, value } = transactionSchema.validate(req.body);
      if (error) return res.status(400).json({ error: error.details[0].message });

      const tx = await db.transaction(async (trx) => {
        const tx = await AssetModel.createTransaction({
          asset_id: assetId,
          type: value.type,
          from_dept_id: asset.dept_id,
          to_dept_id: value.to_dept_id || null,
          initiated_by: user.id,
          reason: value.reason,
          memo_file_path: value.memo_file_path,
        }, trx);

        await AssetModel.logActivity({
          asset_id: assetId,
          action: 'transaction_initiated',
          description: `Asset ${value.type} transaction initiated`,
          performed_by: user.id,
          details: { transaction_id: tx.id, type: value.type }
        }, trx);

        return tx;
      });

      NotificationService.onAssetTransactionInitiated(tx, asset.name).catch(console.error);

      res.status(201).json({ transaction: tx });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  },

  async adminApproveTransaction(req: AuthRequest, res: Response) {
    try {
      const txId = getStringParam(req.params.txId);
      const user = req.user;
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      if (user.role !== 'admin') return res.status(403).json({ error: 'Only admins can give final approval' });

      const existing = await AssetModel.findTransactionById(txId);
      if (!existing) return res.status(404).json({ error: 'Transaction not found' });
      if (existing.status !== 'initiated') {
        return res.status(400).json({ error: 'Transaction must be in initiated status for admin approval' });
      }

      const { admin_notes } = req.body;
      const tx = await db.transaction(async (trx) => {
        const tx = await AssetModel.adminApproveTransaction(txId, user.id, admin_notes, trx);

        await AssetModel.logActivity({
          asset_id: existing.asset_id,
          action: 'transaction_admin_approved',
          description: `Asset ${existing.type} transaction approved by admin`,
          performed_by: user.id,
          details: { transaction_id: txId, type: existing.type, status: tx.status }
        }, trx);

        return tx;
      });

      AssetModel.findById(existing.asset_id).then(asset => {
        if (asset) {
          NotificationService.onAssetTransactionReviewed(tx, asset.name).catch(console.error);
        }
      });

      res.json({ transaction: tx });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  },

  async adminRejectTransaction(req: AuthRequest, res: Response) {
    try {
      const txId = getStringParam(req.params.txId);
      const user = req.user;
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      if (user.role !== 'admin') return res.status(403).json({ error: 'Only admins can reject transactions at this stage' });

      const existing = await AssetModel.findTransactionById(txId);
      if (!existing) return res.status(404).json({ error: 'Transaction not found' });
      if (existing.status !== 'initiated') {
        return res.status(400).json({ error: 'Transaction must be in initiated status for admin rejection' });
      }

      const { admin_notes } = req.body;
      if (!admin_notes?.trim()) {
        return res.status(400).json({ error: 'A reason is required when rejecting a transaction' });
      }

      const tx = await AssetModel.adminRejectTransaction(txId, user.id, admin_notes);

      await AssetModel.logActivity({
        asset_id: existing.asset_id,
        action: 'transaction_rejected',
        description: `Asset ${existing.type} transaction rejected by admin`,
        performed_by: user.id,
        details: { transaction_id: txId, type: existing.type, status: 'rejected' }
      });

      AssetModel.findById(existing.asset_id).then(asset => {
        if (asset) {
          NotificationService.onAssetTransactionReviewed(tx, asset.name).catch(console.error);
        }
      });

      res.json({ transaction: tx });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  },

  async acceptTransaction(req: AuthRequest, res: Response) {
    try {
      const txId = getStringParam(req.params.txId);
      const user = req.user;
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      const tx = await AssetModel.findTransactionById(txId);
      if (!tx) return res.status(404).json({ error: 'Transaction not found' });

      const userDeptId = await getUserDeptId(user.id);
      const isAdmin = user.role === 'admin';
      if (!isAdmin && (!userDeptId || tx.to_dept_id !== userDeptId)) {
        return res.status(403).json({ error: 'Only the receiving department head can accept this' });
      }

      const updated = await db.transaction(async (trx) => {
        const updated = await AssetModel.acceptTransaction(txId, user.id, trx);

        await AssetModel.logActivity({
          asset_id: tx.asset_id,
          action: 'transaction_accepted',
          description: `Asset ${tx.type} transfer accepted — awaiting admin closure`,
          performed_by: user.id,
          details: { transaction_id: txId, type: tx.type }
        }, trx);

        return updated;
      });

      res.json({ transaction: updated });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  },

  async executeTransaction(req: AuthRequest, res: Response) {
    try {
      const txId = getStringParam(req.params.txId);
      const user = req.user;
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      const isAssetOfficer = user.staffRoles?.includes('ASSET_OFFICER');
      if (!isAssetOfficer) return res.status(403).json({ error: 'Only Asset Officers can mark transactions as executed' });

      const existing = await AssetModel.findTransactionById(txId);
      if (!existing) return res.status(404).json({ error: 'Transaction not found' });
      if (existing.type === 'transfer') return res.status(400).json({ error: 'Transfer transactions cannot be marked as executed by Asset Officer' });
      if (existing.status !== 'admin_approved') return res.status(400).json({ error: 'Transaction must be in admin_approved status to execute' });

      const tx = await AssetModel.executeTransaction(txId, user.id);

      await AssetModel.logActivity({
        asset_id: existing.asset_id,
        action: 'transaction_executed',
        description: `Asset ${existing.type} transaction marked as executed by Asset Officer`,
        performed_by: user.id,
        details: { transaction_id: txId, type: existing.type }
      });

      res.json({ transaction: tx });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  },

  async closeTransaction(req: AuthRequest, res: Response) {
    try {
      const txId = getStringParam(req.params.txId);
      const user = req.user;
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      if (user.role !== 'admin') return res.status(403).json({ error: 'Only admins can close transactions' });

      const existing = await AssetModel.findTransactionById(txId);
      if (!existing) return res.status(404).json({ error: 'Transaction not found' });
      if (existing.status !== 'in_progress') return res.status(400).json({ error: 'Transaction must be in in_progress status to close' });

      const tx = await AssetModel.closeTransaction(txId, user.id);

      await AssetModel.logActivity({
        asset_id: existing.asset_id,
        action: 'transaction_completed',
        description: `Asset ${existing.type} transaction closed and completed by admin`,
        performed_by: user.id,
        details: { transaction_id: txId, type: existing.type }
      });

      AssetModel.findById(existing.asset_id).then(asset => {
        if (asset) {
          NotificationService.onAssetTransactionCompleted(tx, asset.name).catch(console.error);
        }
      });

      res.json({ transaction: tx });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  },

  async getPendingTransactions(req: AuthRequest, res: Response) {
    try {
      const user = req.user;
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      const isAssetOfficer = user.staffRoles?.includes('ASSET_OFFICER') || user.role === 'admin';
      if (!isAssetOfficer) return res.status(403).json({ error: 'Unauthorized' });

      const { type, status } = req.query;
      const transactions = await AssetModel.findPendingTransactions({ type: type as any, status: status as any });
      res.json({ transactions });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  },

  async getIncomingTransactions(req: AuthRequest, res: Response) {
    try {
      const user = req.user;
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      const userDeptId = await getUserDeptId(user.id);
      if (!userDeptId) return res.json({ transactions: [] });

      const transactions = await AssetModel.findIncomingTransactions(userDeptId);
      res.json({ transactions });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  },

  async uploadDocument(req: AuthRequest, res: Response) {
    try {
      const id = getStringParam(req.params.id);
      const user = req.user;
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      const file = (req as any).file;
      if (!file) return res.status(400).json({ error: 'No file uploaded' });

      const asset = await AssetModel.findById(id);
      if (!asset) return res.status(404).json({ error: 'Asset not found' });

      const { document_type, description } = req.body;
      const doc = await AssetModel.addDocument({
        asset_id: id,
        document_type: document_type || 'other',
        file_name: file.originalname,
        file_path: `/uploads/assets/${id}/${file.filename}`,
        description: description || null,
        uploaded_by: user.id,
      });

      res.status(201).json({ document: doc });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  },

  async deleteDocument(req: AuthRequest, res: Response) {
    try {
      const docId = getStringParam(req.params.docId);
      const user = req.user;
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      const doc = await AssetModel.findDocumentById(docId);
      if (!doc) return res.status(404).json({ error: 'Document not found' });

      if (user.role !== 'admin' && doc.uploaded_by !== user.id) {
        return res.status(403).json({ error: 'Unauthorized' });
      }

      await AssetModel.deleteDocument(docId, user.id);
      res.json({ message: 'Document deleted successfully' });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  },

};
