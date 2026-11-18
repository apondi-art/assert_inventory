import { PaymentModel, CreatePaymentInput, UpdatePaymentInput, PaymentStatus, PaymentMethod } from '../models/Payment.js';
import { ProjectModel } from '../models/Project.js';
import db from '../config/db.config.js';

const TERMINAL_PROJECT_STATUSES = ['completed', 'cancelled'];

const VALID_PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['approved', 'cancelled'],
  approved: ['awaiting_payment', 'cancelled'],
  awaiting_payment: ['paid', 'cancelled'],
  paid: [],
  cancelled: [],
};

export const PaymentService = {
  async create(input: CreatePaymentInput) {
    const project = await ProjectModel.findById(input.project_id);
    if (!project) {
      throw { status: 404, message: 'Project not found' };
    }
    if (TERMINAL_PROJECT_STATUSES.includes(project.status)) {
      throw { status: 400, message: `Cannot create payments for a ${project.status} project` };
    }

    const paymentNumber = await PaymentModel.getNextPaymentNumber();

    const payment = await db.transaction(async (trx) => {
      const payment = await PaymentModel.create({ ...input, payment_number: paymentNumber }, trx);
      await ProjectModel.logActivity({
        project_id: input.project_id,
        action: 'payment_created',
        performed_by: input.authorized_by || input.recorded_by,
        details: {
          payment_id: payment.id,
          payment_number: paymentNumber,
          amount: input.amount,
          milestone_id: input.milestone_id
        },
        description: null,
        from_status: null,
        to_status: null
      }, trx);
      return payment;
    });

    return PaymentModel.findById(payment.id);
  },

  async getById(id: string) {
    return PaymentModel.findById(id);
  },

  async getByProjectId(projectId: string) {
    return PaymentModel.findByProjectId(projectId);
  },

  async update(id: string, data: UpdatePaymentInput, updatedBy: string) {
    const existing = await PaymentModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Payment not found' };
    }

    if (!['pending', 'confirmed'].includes(existing.status)) {
      throw { status: 400, message: `Cannot edit a ${existing.status} payment` };
    }

    if (data.status) {
      const allowed = VALID_PAYMENT_TRANSITIONS[existing.status];
      if (!allowed.includes(data.status)) {
        throw { status: 400, message: `Cannot transition from ${existing.status} to ${data.status}` };
      }
    }

    await db.transaction(async (trx) => {
      await PaymentModel.update(id, data, trx);
      await ProjectModel.logActivity({
        project_id: existing.project_id,
        action: 'payment_updated',
        performed_by: updatedBy,
        details: {
          payment_id: id,
          payment_number: existing.payment_number,
          changes: Object.keys(data)
        },
        description: null,
        from_status: null,
        to_status: null
      }, trx);
    });

    return PaymentModel.findById(id);
  },

  async confirm(id: string, confirmedBy: string, notes: string) {
    const existing = await PaymentModel.findById(id);
    if (!existing) throw { status: 404, message: 'Payment not found' };
    if (existing.status !== 'pending') {
      throw { status: 400, message: 'Only pending payments can be confirmed' };
    }

    await db.transaction(async (trx) => {
      await PaymentModel.confirm(id, confirmedBy, notes, trx);
      await ProjectModel.logActivity({
        project_id: existing.project_id,
        action: 'payment_confirmed',
        performed_by: confirmedBy,
        details: { payment_id: id, payment_number: existing.payment_number },
        description: null, from_status: null, to_status: null
      }, trx);
    });

    return PaymentModel.findById(id);
  },

  async adminApprove(id: string, approvedBy: string, notes: string) {
    const existing = await PaymentModel.findById(id);
    if (!existing) throw { status: 404, message: 'Payment not found' };
    if (existing.status !== 'confirmed') {
      throw { status: 400, message: 'Only confirmed payments can be approved' };
    }

    await db.transaction(async (trx) => {
      await PaymentModel.adminApprove(id, approvedBy, notes, trx);
      await ProjectModel.logActivity({
        project_id: existing.project_id,
        action: 'payment_approved',
        performed_by: approvedBy,
        details: { payment_id: id, payment_number: existing.payment_number },
        description: null, from_status: null, to_status: null
      }, trx);
    });

    return PaymentModel.findById(id);
  },

  async requestPaid(id: string, requestedBy: string, data: { payment_date: string; payment_method: PaymentMethod }) {
    const existing = await PaymentModel.findById(id);
    if (!existing) throw { status: 404, message: 'Payment not found' };
    if (existing.status !== 'approved') {
      throw { status: 400, message: 'Only approved payments can be submitted for payment' };
    }

    await db.transaction(async (trx) => {
      await PaymentModel.requestPaid(id, requestedBy, data, trx);
      await ProjectModel.logActivity({
        project_id: existing.project_id,
        action: 'payment_request_paid',
        performed_by: requestedBy,
        details: { payment_id: id, payment_number: existing.payment_number, payment_date: data.payment_date, payment_method: data.payment_method },
        description: null, from_status: null, to_status: null
      }, trx);
    });

    return PaymentModel.findById(id);
  },

  async adminMarkPaid(id: string, markedBy: string, data: { payment_date: string; payment_method: PaymentMethod; notes: string }) {
    const existing = await PaymentModel.findById(id);
    if (!existing) throw { status: 404, message: 'Payment not found' };
    if (existing.status !== 'awaiting_payment') {
      throw { status: 400, message: 'Only awaiting_payment payments can be marked as paid' };
    }

    await db.transaction(async (trx) => {
      await PaymentModel.adminMarkPaid(id, markedBy, data, trx);
      await ProjectModel.logActivity({
        project_id: existing.project_id,
        action: 'payment_paid',
        performed_by: markedBy,
        details: { payment_id: id, payment_number: existing.payment_number, amount: existing.amount, payment_date: data.payment_date, payment_method: data.payment_method },
        description: null, from_status: null, to_status: null
      }, trx);
    });

    return PaymentModel.findById(id);
  },

  async markPaid(id: string, paymentDate: string, paymentMethod: PaymentMethod, markedBy: string) {
    const existing = await PaymentModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Payment not found' };
    }

    if (existing.status !== 'pending') {
      throw { status: 400, message: 'Only pending payments can be marked as paid' };
    }

    await db.transaction(async (trx) => {
      await PaymentModel.update(id, {
        status: 'paid',
        payment_date: paymentDate,
        payment_method: paymentMethod,
      }, trx);

      await ProjectModel.logActivity({
        project_id: existing.project_id,
        action: 'payment_paid',
        performed_by: markedBy,
        details: {
          payment_id: id,
          payment_number: existing.payment_number,
          amount: existing.amount,
          payment_date: paymentDate,
          payment_method: paymentMethod
        },
        description: null,
        from_status: null,
        to_status: null
      }, trx);
    });

    return PaymentModel.findById(id);
  },

  async cancel(id: string, cancelledBy: string) {
    const existing = await PaymentModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Payment not found' };
    }

    if (['paid', 'cancelled'].includes(existing.status)) {
      throw { status: 400, message: 'Cannot cancel a paid or already cancelled payment' };
    }

    await db.transaction(async (trx) => {
      await PaymentModel.update(id, { status: 'cancelled' }, trx);
      await ProjectModel.logActivity({
        project_id: existing.project_id,
        action: 'payment_cancelled',
        performed_by: cancelledBy,
        details: {
          payment_id: id,
          payment_number: existing.payment_number,
          amount: existing.amount
        },
        description: null,
        from_status: null,
        to_status: null
      }, trx);
    });

    return PaymentModel.findById(id);
  },

  async delete(id: string, deletedBy: string) {
    const existing = await PaymentModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Payment not found' };
    }
    if (existing.status === 'paid') {
      throw { status: 400, message: 'Cannot delete a paid payment record' };
    }

    await db.transaction(async (trx) => {
      await PaymentModel.delete(id, trx);
      await ProjectModel.logActivity({
        project_id: existing.project_id,
        action: 'payment_deleted',
        performed_by: deletedBy,
        details: {
          payment_id: id,
          payment_number: existing.payment_number,
          amount: existing.amount
        },
        description: null,
        from_status: null,
        to_status: null
      }, trx);
    });
  },

  // Document methods
  async getDocuments(paymentId: string) {
    return PaymentModel.findDocumentsByPaymentId(paymentId);
  },

  async addDocument(paymentId: string, data: {
    document_type: string;
    file_name: string;
    file_path: string;
    uploaded_by: string;
  }) {
    const payment = await PaymentModel.findById(paymentId);
    if (!payment) {
      throw { status: 404, message: 'Payment not found' };
    }
    if (payment.status === 'cancelled') {
      throw { status: 400, message: 'Cannot upload documents to a cancelled payment' };
    }

    const document = await db.transaction(async (trx) => {
      const document = await PaymentModel.addDocument({
        payment_id: paymentId,
        document_type: data.document_type as any,
        file_name: data.file_name,
        file_path: data.file_path,
        uploaded_by: data.uploaded_by,
      }, trx);

      await ProjectModel.logActivity({
        project_id: payment.project_id,
        action: 'document_uploaded',
        performed_by: data.uploaded_by,
        details: {
          document_id: document.id,
          document_type: data.document_type,
          file_name: data.file_name,
          context: 'payment',
          payment_id: paymentId,
          payment_number: payment.payment_number
        },
        description: null,
        from_status: null,
        to_status: null
      }, trx);

      return document;
    });

    return document;
  },

  async deleteDocument(documentId: string) {
    await PaymentModel.deleteDocument(documentId);
  },
};
