import db from '../config/db.config.js';
import type { Knex } from 'knex';

export type AssetCategory = 'Land' | 'Vehicle' | 'Building' | 'Equipment' | 'Furniture' | 'Other';
export type AssetCondition = 'good' | 'fair' | 'poor' | 'condemned';
export type AssetVerificationStatus = 'pending' | 'dept_verified' | 'verified';
export type AssetLifecycleStatus = 'active' | 'disposed' | 'retired' | 'maintenance';
export type AssetTransactionType = 'transfer' | 'disposal' | 'lease' | 'retirement';
export type AssetTransactionStatus = 'initiated' | 'admin_approved' | 'awaiting_acceptance' | 'in_progress' | 'completed' | 'rejected';

export interface Asset {
  id: string;
  asset_number: string;
  name: string;
  category: AssetCategory;
  dept_id: string | null;
  condition: AssetCondition;
  verification_status: AssetVerificationStatus;
  status: AssetLifecycleStatus;
  dept_verified_by: string | null;
  dept_verified_at: Date | null;
  admin_verified_by: string | null;
  admin_verified_at: Date | null;
  metadata: Record<string, any> | null;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
  // Joined fields
  department_name?: string;
  dept_verified_by_name?: string;
  admin_verified_by_name?: string;
  created_by_name?: string;
}

export interface AssetActivity {
  id: string;
  asset_id: string;
  action: string;
  description: string | null;
  performed_by: string | null;
  performed_by_name?: string;
  details: any;
  created_at: Date;
}

export interface AssetDocument {
  id: string;
  asset_id: string;
  document_type: string;
  file_name: string;
  file_path: string;
  description: string | null;
  uploaded_by: string | null;
  uploaded_at: Date;
  uploaded_by_name?: string;
}

export interface AssetConditionHistory {
  id: string;
  asset_id: string;
  from_condition: string;
  to_condition: string;
  changed_by: string | null;
  notes: string | null;
  created_at: Date;
  changed_by_name?: string;
}

export interface AssetTransaction {
  id: string;
  asset_id: string;
  type: AssetTransactionType;
  status: AssetTransactionStatus;
  from_dept_id: string | null;
  to_dept_id: string | null;
  initiated_by: string | null;
  initiated_at: Date;
  accepted_by: string | null;
  accepted_at: Date | null;
  admin_approved_by: string | null;
  admin_approved_at: Date | null;
  reason: string | null;
  admin_notes: string | null;
  memo_file_path: string | null;
  created_at: Date;
  updated_at: Date;
  // Joined
  asset_name?: string;
  asset_number?: string;
  from_dept_name?: string;
  to_dept_name?: string;
  initiated_by_name?: string;
  accepted_by_name?: string;
}

export interface CreateAssetInput {
  asset_number: string;
  name: string;
  category: AssetCategory;
  dept_id: string;
  condition?: AssetCondition;
  metadata?: Record<string, any>;
  created_by: string;
}

export interface UpdateAssetInput {
  name?: string;
  category?: AssetCategory;
  dept_id?: string;
  condition?: AssetCondition;
  status?: AssetLifecycleStatus;
  metadata?: Record<string, any>;
}

export const AssetModel = {
  async findById(id: string): Promise<Asset | undefined> {
    return db('assets')
      .select(
        'assets.*',
        'departments.name as department_name',
        'dv.full_name as dept_verified_by_name',
        'av.full_name as admin_verified_by_name',
        'cb.full_name as created_by_name',
      )
      .leftJoin('departments', 'assets.dept_id', 'departments.id')
      .leftJoin('users as dv', 'assets.dept_verified_by', 'dv.id')
      .leftJoin('users as av', 'assets.admin_verified_by', 'av.id')
      .leftJoin('users as cb', 'assets.created_by', 'cb.id')
      .where('assets.id', id)
      .whereNull('assets.deleted_at')
      .first();
  },

  async logActivity(data: {
    asset_id: string;
    action: string;
    description?: string;
    performed_by: string | null;
    details?: any;
  }, trx?: Knex.Transaction): Promise<void> {
    const qb = trx || db;
    await qb('asset_activity').insert({
      ...data,
      details: data.details ? JSON.stringify(data.details) : null
    });
  },

  async findActivityByAssetId(assetId: string): Promise<AssetActivity[]> {
    return db('asset_activity')
      .select('asset_activity.*', 'u.full_name as performed_by_name')
      .leftJoin('users as u', 'asset_activity.performed_by', 'u.id')
      .where('asset_activity.asset_id', assetId)
      .orderBy('asset_activity.created_at', 'desc');
  },

  async findAll(filters?: {
    dept_id?: string;
    condition?: AssetCondition;
    verification_status?: AssetVerificationStatus;
    category?: AssetCategory;
    status?: AssetLifecycleStatus;
    departmentIds?: string[];
  }): Promise<Asset[]> {
    let query = db('assets')
      .select(
        'assets.*',
        'departments.name as department_name',
        'cb.full_name as created_by_name',
      )
      .leftJoin('departments', 'assets.dept_id', 'departments.id')
      .leftJoin('users as cb', 'assets.created_by', 'cb.id')
      .whereNull('assets.deleted_at')
      .orderBy('assets.created_at', 'desc');

    if (filters?.dept_id) {
      query = query.where('assets.dept_id', filters.dept_id);
    }
    if (filters?.condition) {
      query = query.where('assets.condition', filters.condition);
    }
    if (filters?.verification_status) {
      query = query.where('assets.verification_status', filters.verification_status);
    }
    if (filters?.category) {
      query = query.where('assets.category', filters.category);
    }
    if (filters?.status) {
      query = query.where('assets.status', filters.status);
    }
    if (filters?.departmentIds?.length) {
      query = query.whereIn('assets.dept_id', filters.departmentIds);
    }

    return query;
  },

  async create(data: CreateAssetInput, trx?: Knex.Transaction): Promise<Asset> {
    const qb = trx || db;
    const [asset] = await qb('assets')
      .insert({
        asset_number: data.asset_number,
        name: data.name,
        category: data.category,
        dept_id: data.dept_id,
        condition: data.condition || 'good',
        verification_status: 'pending',
        status: 'active',
        metadata: data.metadata ? JSON.stringify(data.metadata) : null,
        created_by: data.created_by,
      })
      .returning('*');
    return asset;
  },

  async update(id: string, data: UpdateAssetInput): Promise<Asset | undefined> {
    // Check if condition is changing
    if (data.condition) {
      const current = await db('assets').where({ id }).first();
      if (current && current.condition !== data.condition) {
        await AssetModel.logConditionChange({
          asset_id: id,
          from_condition: current.condition,
          to_condition: data.condition,
          changed_by: null,
          notes: null,
        });
      }
    }

    const [asset] = await db('assets')
      .where({ id })
      .update({
        ...data,
        metadata: data.metadata ? JSON.stringify(data.metadata) : undefined,
        updated_at: db.fn.now(),
      })
      .returning('*');
    return asset;
  },

  async updateWithUser(id: string, data: UpdateAssetInput, userId: string): Promise<Asset | undefined> {
    if (data.condition) {
      const current = await db('assets').where({ id }).first();
      if (current && current.condition !== data.condition) {
        await AssetModel.logConditionChange({
          asset_id: id,
          from_condition: current.condition,
          to_condition: data.condition,
          changed_by: userId,
          notes: null,
        });
      }
    }

    const [asset] = await db('assets')
      .where({ id })
      .update({
        ...data,
        metadata: data.metadata ? JSON.stringify(data.metadata) : undefined,
        updated_at: db.fn.now(),
      })
      .returning('*');
    return asset;
  },

  async getNextAssetNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const result = await db('assets')
      .whereRaw('asset_number LIKE ?', [`AST-${year}-%`])
      .count('* as count')
      .first();
    const count = parseInt((result as any).count || '0', 10) + 1;
    return `AST-${year}-${count.toString().padStart(4, '0')}`;
  },

  // Document methods
  async findDocumentsByAssetId(assetId: string, includeDeleted = false): Promise<AssetDocument[]> {
    let query = db('asset_documents')
      .select('asset_documents.*', 'u.full_name as uploaded_by_name')
      .leftJoin('users as u', 'asset_documents.uploaded_by', 'u.id')
      .where('asset_documents.asset_id', assetId)
      .orderBy('asset_documents.uploaded_at', 'desc');
    
    if (!includeDeleted) {
      query = query.whereNull('asset_documents.deleted_at');
    }
    
    return query;
  },

  async addDocument(data: Omit<AssetDocument, 'id' | 'uploaded_at' | 'uploaded_by_name'>): Promise<AssetDocument> {
    const [doc] = await db('asset_documents').insert(data).returning('*');
    return doc;
  },

  async deleteDocument(id: string, userId?: string): Promise<void> {
    const doc = await db('asset_documents').where({ id }).first();
    if (!doc) return;

    if (userId) {
      await db('asset_documents')
        .where({ id })
        .update({
          deleted_at: new Date(),
        });
      
      await db('asset_activity').insert({
        asset_id: doc.asset_id,
        action: 'document_deleted',
        description: `Document "${doc.file_name}" was deleted`,
        performed_by: userId,
        details: JSON.stringify({ document_id: id, file_name: doc.file_name })
      });
    } else {
      await db('asset_documents').where({ id }).delete();
    }
  },

  async findDocumentById(id: string): Promise<AssetDocument | undefined> {
    return db('asset_documents').where({ id }).first();
  },

  // Condition history methods
  async findConditionHistoryByAssetId(assetId: string): Promise<AssetConditionHistory[]> {
    return db('asset_condition_history')
      .select('asset_condition_history.*', 'u.full_name as changed_by_name')
      .leftJoin('users as u', 'asset_condition_history.changed_by', 'u.id')
      .where('asset_condition_history.asset_id', assetId)
      .orderBy('asset_condition_history.created_at', 'desc');
  },

  async logConditionChange(data: {
    asset_id: string;
    from_condition: string;
    to_condition: string;
    changed_by: string | null;
    notes: string | null;
  }): Promise<AssetConditionHistory> {
    const [entry] = await db('asset_condition_history').insert(data).returning('*');
    return entry;
  },

  // Unified Transaction Methods
  async createTransaction(data: {
    asset_id: string;
    type: AssetTransactionType;
    from_dept_id: string | null;
    to_dept_id: string | null;
    initiated_by: string;
    reason?: string;
    memo_file_path?: string;
  }, trx?: Knex.Transaction): Promise<AssetTransaction> {
    const qb = trx || db;
    const [tx] = await qb('asset_transactions')
      .insert({
        ...data,
        status: 'initiated',
      })
      .returning('*');
    return tx;
  },

  async findTransactionById(id: string): Promise<AssetTransaction | undefined> {
    return db('asset_transactions').where({ id }).first();
  },

  async findTransactionsByAssetId(assetId: string): Promise<AssetTransaction[]> {
    return db('asset_transactions')
      .select(
        'asset_transactions.*',
        'fd.name as from_dept_name',
        'td.name as to_dept_name',
        'ib.full_name as initiated_by_name',
        'ab.full_name as accepted_by_name',
      )
      .leftJoin('departments as fd', 'asset_transactions.from_dept_id', 'fd.id')
      .leftJoin('departments as td', 'asset_transactions.to_dept_id', 'td.id')
      .leftJoin('users as ib', 'asset_transactions.initiated_by', 'ib.id')
      .leftJoin('users as ab', 'asset_transactions.accepted_by', 'ab.id')
      .where('asset_transactions.asset_id', assetId)
      .orderBy('asset_transactions.created_at', 'desc');
  },

  async findPendingTransactions(filters?: { type?: AssetTransactionType; status?: AssetTransactionStatus }): Promise<AssetTransaction[]> {
    let query = db('asset_transactions')
      .select(
        'asset_transactions.*',
        'a.name as asset_name',
        'a.asset_number',
        'fd.name as from_dept_name',
        'td.name as to_dept_name',
        'ib.full_name as initiated_by_name',
      )
      .leftJoin('assets as a', 'asset_transactions.asset_id', 'a.id')
      .leftJoin('departments as fd', 'asset_transactions.from_dept_id', 'fd.id')
      .leftJoin('departments as td', 'asset_transactions.to_dept_id', 'td.id')
      .leftJoin('users as ib', 'asset_transactions.initiated_by', 'ib.id')
      .where('asset_transactions.status', filters?.status || 'initiated')
      .orderBy('asset_transactions.created_at', 'asc');

    if (filters?.type) {
      query = query.where('asset_transactions.type', filters.type);
    }

    return query;
  },

  async adminApproveTransaction(id: string, adminId: string, notes?: string, trx?: Knex.Transaction): Promise<AssetTransaction> {
    const qb = trx || db;
    const transaction = await qb('asset_transactions').where({ id }).first();
    if (!transaction) throw new Error('Transaction not found');

    // For transfers: move to awaiting_acceptance; for non-transfers: admin_approved (awaits AO execution)
    const nextStatus = transaction.type === 'transfer' ? 'awaiting_acceptance' : 'admin_approved';

    const [updated] = await qb('asset_transactions')
      .where({ id })
      .update({
        status: nextStatus,
        admin_approved_by: adminId,
        admin_approved_at: db.fn.now(),
        admin_notes: notes || transaction.admin_notes,
        updated_at: db.fn.now(),
      })
      .returning('*');
    return updated;
  },

  async adminRejectTransaction(id: string, adminId: string, notes?: string): Promise<AssetTransaction> {
    const transaction = await db('asset_transactions').where({ id }).first();
    if (!transaction) throw new Error('Transaction not found');

    const [updated] = await db('asset_transactions')
      .where({ id })
      .update({
        status: 'rejected',
        admin_approved_by: adminId,
        admin_approved_at: db.fn.now(),
        admin_notes: notes || transaction.admin_notes,
        updated_at: db.fn.now(),
      })
      .returning('*');
    return updated;
  },

  async acceptTransaction(id: string, acceptedBy: string, trx?: Knex.Transaction): Promise<AssetTransaction> {
    const qb = trx || db;
    const [updated] = await qb('asset_transactions')
      .where({ id })
      .update({
        status: 'in_progress',
        accepted_by: acceptedBy,
        accepted_at: db.fn.now(),
        updated_at: db.fn.now(),
      })
      .returning('*');
    return updated;
  },

  async executeTransaction(id: string, _userId: string): Promise<AssetTransaction> {
    const transaction = await db('asset_transactions').where({ id }).first();
    if (!transaction) throw new Error('Transaction not found');
    if (transaction.type === 'transfer') throw new Error('Transfer transactions are not executed by Asset Officer');
    if (transaction.status !== 'admin_approved') throw new Error('Transaction must be in admin_approved status to execute');

    const [updated] = await db('asset_transactions')
      .where({ id })
      .update({
        status: 'in_progress',
        updated_at: db.fn.now(),
      })
      .returning('*');
    return updated;
  },

  async closeTransaction(id: string, adminId: string): Promise<AssetTransaction> {
    const transaction = await db('asset_transactions').where({ id }).first();
    if (!transaction) throw new Error('Transaction not found');
    if (transaction.status !== 'in_progress') throw new Error('Transaction must be in in_progress status to close');

    const [updated] = await db('asset_transactions')
      .where({ id })
      .update({
        status: 'completed',
        closed_by: adminId,
        closed_at: db.fn.now(),
        updated_at: db.fn.now(),
      })
      .returning('*');

    await AssetModel.finalizeTransaction(id);
    return updated;
  },

  async finalizeTransaction(id: string): Promise<void> {
    const tx = await db('asset_transactions').where({ id }).first();
    if (!tx) return;

    const assetUpdates: any = { updated_at: db.fn.now() };

    switch (tx.type) {
      case 'transfer':
        if (tx.to_dept_id) {
          assetUpdates.dept_id = tx.to_dept_id;
        }
        break;
      case 'disposal':
        assetUpdates.status = 'disposed';
        break;
      case 'retirement':
        assetUpdates.status = 'retired';
        break;
    }

    await db('assets').where({ id: tx.asset_id }).update(assetUpdates);
  },

  async findIncomingTransactions(toDeptId: string): Promise<AssetTransaction[]> {
    return db('asset_transactions')
      .select(
        'asset_transactions.*',
        'a.name as asset_name',
        'a.asset_number',
        'fd.name as from_dept_name',
        'td.name as to_dept_name',
        'ib.full_name as initiated_by_name',
      )
      .leftJoin('assets as a', 'asset_transactions.asset_id', 'a.id')
      .leftJoin('departments as fd', 'asset_transactions.from_dept_id', 'fd.id')
      .leftJoin('departments as td', 'asset_transactions.to_dept_id', 'td.id')
      .leftJoin('users as ib', 'asset_transactions.initiated_by', 'ib.id')
      .where('asset_transactions.to_dept_id', toDeptId)
      .where('asset_transactions.status', 'awaiting_acceptance')
      .orderBy('asset_transactions.created_at', 'asc');
  },

  async hasPendingTransaction(assetId: string): Promise<boolean> {
    const pending = await db('asset_transactions')
      .where({ asset_id: assetId })
      .whereIn('status', ['initiated', 'admin_approved', 'awaiting_acceptance', 'in_progress'])
      .first();
    return !!pending;
  },

};
