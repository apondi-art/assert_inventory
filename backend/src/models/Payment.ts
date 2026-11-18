import db from '../config/db.config.js';
import type { Knex } from 'knex';

export type PaymentType = 'milestone' | 'final' | 'advance';
export type PaymentStatus = 'pending' | 'confirmed' | 'approved' | 'awaiting_payment' | 'paid' | 'cancelled';
export type PaymentMethod = 'bank_transfer' | 'cheque' | 'mpesa' | 'cash';
export type PaymentDocumentType = 'invoice' | 'receipt' | 'voucher' | 'other';

export interface ProjectPayment {
  id: string;
  project_id: string;
  payment_number: string;
  payment_type: PaymentType;
  description: string | null;
  amount: number;
  status: PaymentStatus;
  recorded_by: string;
  authorized_by: string | null;
  payment_date: string | null;
  payment_method: PaymentMethod | null;
  milestone_id: string | null;
  confirmed_by: string | null;
  confirmed_at: Date | null;
  confirmation_notes: string | null;
  admin_approved_by: string | null;
  admin_approved_at: Date | null;
  approval_notes: string | null;
  paid_notes: string | null;
  created_at: Date;
  updated_at: Date;
  // Joined fields
  recorded_by_name?: string;
  authorized_by_name?: string;
  milestone_title?: string;
  confirmed_by_name?: string;
  admin_approved_by_name?: string;
}

export interface PaymentDocument {
  id: string;
  payment_id: string;
  document_type: PaymentDocumentType;
  file_name: string;
  file_path: string;
  uploaded_by: string;
  uploaded_at: Date;
  // Joined fields
  uploaded_by_name?: string;
}

export interface CreatePaymentInput {
  project_id: string;
  payment_type: PaymentType;
  description?: string;
  amount: number;
  recorded_by: string;
  authorized_by?: string;
  payment_date?: string;
  payment_method?: PaymentMethod;
  milestone_id?: string;
}

export interface UpdatePaymentInput {
  payment_type?: PaymentType;
  description?: string | null;
  amount?: number;
  status?: PaymentStatus;
  authorized_by?: string | null;
  payment_date?: string | null;
  payment_method?: PaymentMethod | null;
  milestone_id?: string | null;
}

export const PaymentModel = {
  async findById(id: string): Promise<ProjectPayment | undefined> {
    return db('project_payments')
      .select(
        'project_payments.*',
        'recorder.full_name as recorded_by_name',
        'authorizer.full_name as authorized_by_name',
        'project_milestones.title as milestone_title',
        'confirmer.full_name as confirmed_by_name',
        'approver.full_name as admin_approved_by_name',
      )
      .leftJoin('users as recorder', 'project_payments.recorded_by', 'recorder.id')
      .leftJoin('users as authorizer', 'project_payments.authorized_by', 'authorizer.id')
      .leftJoin('project_milestones', 'project_payments.milestone_id', 'project_milestones.id')
      .leftJoin('users as confirmer', 'project_payments.confirmed_by', 'confirmer.id')
      .leftJoin('users as approver', 'project_payments.admin_approved_by', 'approver.id')
      .where('project_payments.id', id)
      .first();
  },

  async findByProjectId(projectId: string): Promise<ProjectPayment[]> {
    return db('project_payments')
      .select(
        'project_payments.*',
        'recorder.full_name as recorded_by_name',
        'authorizer.full_name as authorized_by_name',
        'project_milestones.title as milestone_title',
        'confirmer.full_name as confirmed_by_name',
        'approver.full_name as admin_approved_by_name',
      )
      .leftJoin('users as recorder', 'project_payments.recorded_by', 'recorder.id')
      .leftJoin('users as authorizer', 'project_payments.authorized_by', 'authorizer.id')
      .leftJoin('project_milestones', 'project_payments.milestone_id', 'project_milestones.id')
      .leftJoin('users as confirmer', 'project_payments.confirmed_by', 'confirmer.id')
      .leftJoin('users as approver', 'project_payments.admin_approved_by', 'approver.id')
      .where('project_payments.project_id', projectId)
      .orderBy('project_payments.created_at', 'desc');
  },

  async findPendingActions(userId: string, role: string, staffRoles: string[]): Promise<ProjectPayment[]> {
    const base = db('project_payments')
      .select(
        'project_payments.*',
        'projects.title as project_title',
        'projects.project_number',
      )
      .leftJoin('projects', 'project_payments.project_id', 'projects.id');

    if (role === 'admin') {
      // Admin acts on confirmed (approve) and awaiting_payment (mark paid)
      return base.whereIn('project_payments.status', ['confirmed', 'awaiting_payment'])
        .orderBy('project_payments.created_at', 'asc');
    }

    if (staffRoles.includes('FINANCE_CONTROLLER')) {
      // FC acts on approved payments (submit payment request)
      return base.where('project_payments.status', 'approved')
        .orderBy('project_payments.created_at', 'asc');
    }

    // PM acts on pending payments for their projects
    return base.where('project_payments.status', 'pending')
      .whereExists(
        db('projects').select(1)
          .whereRaw('projects.id = project_payments.project_id')
          .where('projects.project_manager_id', userId)
      )
      .orderBy('project_payments.created_at', 'asc');
  },

  async create(data: CreatePaymentInput & { payment_number: string }, trx?: Knex.Transaction): Promise<ProjectPayment> {
    const qb = trx || db;
    const [payment] = await qb('project_payments')
      .insert({
        project_id: data.project_id,
        payment_number: data.payment_number,
        payment_type: data.payment_type,
        description: data.description || null,
        amount: data.amount,
        status: 'pending',
        recorded_by: data.recorded_by,
        authorized_by: data.authorized_by || null,
        payment_date: data.payment_date || null,
        payment_method: data.payment_method || null,
        milestone_id: data.milestone_id || null,
      })
      .returning('*');
    return payment;
  },

  async update(id: string, data: UpdatePaymentInput, trx?: Knex.Transaction): Promise<ProjectPayment | undefined> {
    const qb = trx || db;
    const [payment] = await qb('project_payments')
      .where({ id })
      .update({
        ...data,
        updated_at: db.fn.now(),
      })
      .returning('*');
    return payment;
  },

  async delete(id: string, trx?: Knex.Transaction): Promise<void> {
    const qb = trx || db;
    await qb('project_payments').where({ id }).delete();
  },

  async getNextPaymentNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const result = await db('project_payments')
      .whereRaw("payment_number LIKE ?", [`PAY-${year}-%`])
      .count('* as count')
      .first();

    const count = parseInt((result as any).count || '0', 10) + 1;
    return `PAY-${year}-${count.toString().padStart(4, '0')}`;
  },

  // Payment document methods
  async findDocumentsByPaymentId(paymentId: string): Promise<PaymentDocument[]> {
    return db('payment_documents')
      .select(
        'payment_documents.*',
        'u.full_name as uploaded_by_name'
      )
      .leftJoin('users as u', 'payment_documents.uploaded_by', 'u.id')
      .where('payment_documents.payment_id', paymentId)
      .orderBy('payment_documents.uploaded_at', 'desc');
  },

  async addDocument(data: Omit<PaymentDocument, 'id' | 'uploaded_at' | 'uploaded_by_name'>, trx?: Knex.Transaction): Promise<PaymentDocument> {
    const qb = trx || db;
    const [doc] = await qb('payment_documents')
      .insert(data)
      .returning('*');
    return doc;
  },

  async deleteDocument(id: string): Promise<void> {
    await db('payment_documents').where({ id }).delete();
  },

  async confirm(id: string, userId: string, notes: string, trx?: Knex.Transaction): Promise<ProjectPayment | undefined> {
    const qb = trx || db;
    const [payment] = await qb('project_payments')
      .where({ id })
      .update({
        status: 'confirmed',
        confirmed_by: userId,
        confirmed_at: db.fn.now(),
        confirmation_notes: notes,
        updated_at: db.fn.now(),
      })
      .returning('*');
    return payment;
  },

  async adminApprove(id: string, userId: string, notes: string, trx?: Knex.Transaction): Promise<ProjectPayment | undefined> {
    const qb = trx || db;
    const [payment] = await qb('project_payments')
      .where({ id })
      .update({
        status: 'approved',
        admin_approved_by: userId,
        admin_approved_at: db.fn.now(),
        approval_notes: notes,
        updated_at: db.fn.now(),
      })
      .returning('*');
    return payment;
  },

  async requestPaid(id: string, userId: string, data: { payment_date: string; payment_method: PaymentMethod }, trx?: Knex.Transaction): Promise<ProjectPayment | undefined> {
    const qb = trx || db;
    const [payment] = await qb('project_payments')
      .where({ id })
      .update({
        status: 'awaiting_payment',
        payment_date: data.payment_date,
        payment_method: data.payment_method,
        updated_at: db.fn.now(),
      })
      .returning('*');
    return payment;
  },

  async adminMarkPaid(id: string, userId: string, data: { payment_date: string; payment_method: PaymentMethod; notes: string }, trx?: Knex.Transaction): Promise<ProjectPayment | undefined> {
    const qb = trx || db;
    const [payment] = await qb('project_payments')
      .where({ id })
      .update({
        status: 'paid',
        payment_date: data.payment_date,
        payment_method: data.payment_method,
        paid_notes: data.notes,
        updated_at: db.fn.now(),
      })
      .returning('*');
    return payment;
  },
};
