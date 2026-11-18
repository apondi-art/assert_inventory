'use client';

import { useState, useEffect } from 'react';
import { ProjectPayment, PaymentType, PaymentMethod, PaymentStatus, PaymentDocument, ProjectStatus, Milestone, Project } from '@/lib/types';
import { paymentApi, milestoneApi, fileApi } from '@/lib/api';
import { FileUploadField } from '@/components/ui/FileUploadField';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { MobileActionMenu, ActionItem } from '@/components/ui/MobileActionMenu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/Dialog';
import {
  Plus, Banknote, Loader2, AlertCircle, Pencil, CheckCircle2, XCircle,
  Upload, Paperclip, FileText, Download, ThumbsUp, CreditCard,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

const paymentTypeLabels: Record<PaymentType, string> = {
  milestone: 'Milestone',
  final: 'Final',
  advance: 'Advance',
};

const paymentStatusColors: Record<PaymentStatus, { bg: string; text: string }> = {
  pending: { bg: 'bg-yellow-100', text: 'text-yellow-800' },
  confirmed: { bg: 'bg-blue-100', text: 'text-blue-800' },
  approved: { bg: 'bg-indigo-100', text: 'text-indigo-800' },
  awaiting_payment: { bg: 'bg-purple-100', text: 'text-purple-800' },
  paid: { bg: 'bg-green-100', text: 'text-green-800' },
  cancelled: { bg: 'bg-red-100', text: 'text-red-800' },
};

const paymentStatusLabels: Record<PaymentStatus, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  approved: 'Approved',
  awaiting_payment: 'Awaiting Payment',
  paid: 'Paid',
  cancelled: 'Cancelled',
};

const paymentMethodLabels: Record<PaymentMethod, string> = {
  bank_transfer: 'Bank Transfer',
  cheque: 'Cheque',
  mpesa: 'M-Pesa',
  cash: 'Cash',
};

interface PaymentsTabProps {
  projectId: string;
  isAdmin?: boolean;
  projectStatus?: ProjectStatus;
  project: Project | null;
}

// Extracted component to avoid IIFE issues in production builds
interface PaymentActionsProps {
  payment: ProjectPayment;
  isPM: boolean;
  isAdmin?: boolean;
  isFinanceController: boolean;
  isProjectActive: boolean;
  expandedId: string | null;
  onConfirm: () => void;
  onApprove: () => void;
  onRequestPayment: () => void;
  onMarkAsPaid: () => void;
  onCancel: () => void;
  onEdit: () => void;
  onToggleDocs: () => void;
}

function PaymentActions({
  payment,
  isPM,
  isAdmin,
  isFinanceController,
  isProjectActive,
  expandedId,
  onConfirm,
  onApprove,
  onRequestPayment,
  onMarkAsPaid,
  onCancel,
  onEdit,
  onToggleDocs,
}: PaymentActionsProps) {
  const actions: ActionItem[] = [];

  // PM: confirm pending
  if (payment.status === 'pending' && isPM && isProjectActive) {
    actions.push({
      key: 'confirm',
      icon: <CheckCircle2 className="h-4 w-4" />,
      label: 'Confirm',
      onClick: onConfirm,
      variant: 'primary',
    });
  }

  // Admin: approve confirmed
  if (payment.status === 'confirmed' && isAdmin) {
    actions.push({
      key: 'approve',
      icon: <ThumbsUp className="h-4 w-4" />,
      label: 'Approve',
      onClick: onApprove,
      variant: 'info',
    });
  }

  // FC: request mark as paid on approved
  if (payment.status === 'approved' && isFinanceController && isProjectActive) {
    actions.push({
      key: 'request',
      icon: <CreditCard className="h-4 w-4" />,
      label: 'Request Payment',
      onClick: onRequestPayment,
      variant: 'warning',
    });
  }

  // Admin: final mark as paid on awaiting_payment
  if (payment.status === 'awaiting_payment' && isAdmin) {
    actions.push({
      key: 'pay',
      icon: <CheckCircle2 className="h-4 w-4" />,
      label: 'Mark as Paid',
      onClick: onMarkAsPaid,
      variant: 'success',
    });
  }

  // Cancel: PM or admin on non-terminal
  if (!['paid', 'cancelled'].includes(payment.status) && (isPM || isAdmin) && isProjectActive) {
    actions.push({
      key: 'cancel',
      icon: <XCircle className="h-4 w-4" />,
      label: 'Cancel',
      onClick: onCancel,
      variant: 'danger',
    });
  }

  // Edit: FC on pending/confirmed
  if (['pending', 'confirmed'].includes(payment.status) && isFinanceController && isProjectActive) {
    actions.push({
      key: 'edit',
      icon: <Pencil className="h-4 w-4" />,
      label: 'Edit',
      onClick: onEdit,
      variant: 'default',
    });
  }

  // Documents toggle
  actions.push({
    key: 'docs',
    icon: <Paperclip className="h-4 w-4" />,
    label: expandedId === payment.id ? 'Hide Docs' : 'Documents',
    onClick: onToggleDocs,
    variant: 'default',
  });

  return <MobileActionMenu actions={actions} />;
}

export function PaymentsTab({ projectId, isAdmin, projectStatus, project }: PaymentsTabProps) {
  const { user, isFinanceController } = useAuth();

  const isProjectActive = !['completed', 'cancelled'].includes(projectStatus || '');
  const isPM = project?.project_manager_id === user?.id;

  const [payments, setPayments] = useState<ProjectPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingPayment, setEditingPayment] = useState<ProjectPayment | null>(null);
  const [paymentDocs, setPaymentDocs] = useState<Record<string, PaymentDocument[]>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [formData, setFormData] = useState({
    payment_type: 'milestone' as PaymentType,
    description: '',
    amount: '',
    authorized_by: '',
    milestone_id: '',
  });
  const [attachments, setAttachments] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pay dialog state (used for both request-paid and admin mark-paid)
  const [showPayDialog, setShowPayDialog] = useState(false);
  const [payDialogMode, setPayDialogMode] = useState<'request' | 'admin'>('request');
  const [selectedPayment, setSelectedPayment] = useState<ProjectPayment | null>(null);
  const [payData, setPayData] = useState({
    payment_date: new Date().toISOString().split('T')[0],
    payment_method: 'bank_transfer' as PaymentMethod,
  });
  const [payFile, setPayFile] = useState<File | null>(null);
  const [payNotes, setPayNotes] = useState('');

  // Action dialog (confirm / approve) — requires notes
  const [actionDialog, setActionDialog] = useState<{ payment: ProjectPayment; mode: 'confirm' | 'approve' } | null>(null);
  const [actionNotes, setActionNotes] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const [cancelPaymentId, setCancelPaymentId] = useState<string | null>(null);
  const [cancellingPayment, setCancellingPayment] = useState(false);

  const fetchPayments = async () => {
    try {
      const data = await paymentApi.getByProjectId(projectId);
      setPayments(data.payments);
    } catch (err) {
      console.error('Failed to fetch payments:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayments();
    milestoneApi.getByProjectId(projectId).then(d => setMilestones(d.milestones)).catch(() => {});
  }, [projectId]);

  const fetchDocuments = async (paymentId: string) => {
    try {
      const data = await paymentApi.getDocuments(projectId, paymentId);
      setPaymentDocs(prev => ({ ...prev, [paymentId]: data.documents }));
    } catch (err) {
      console.error('Failed to fetch documents:', err);
    }
  };

  const resetForm = () => {
    setFormData({ payment_type: 'milestone', description: '', amount: '', authorized_by: '', milestone_id: '' });
    setAttachments([]);
    setEditingPayment(null);
    setError(null);
  };

  const handleEdit = (payment: ProjectPayment) => {
    setEditingPayment(payment);
    setFormData({
      payment_type: payment.payment_type,
      description: payment.description || '',
      amount: payment.amount.toString(),
      authorized_by: payment.authorized_by || '',
      milestone_id: payment.milestone_id || '',
    });
    setShowForm(true);
  };

  const handleSubmit = async () => {
    if (!formData.amount || parseFloat(formData.amount) <= 0) {
      setError('Valid amount is required');
      return;
    }
    if (!editingPayment && attachments.length === 0) {
      setError('At least one supporting document is required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      let paymentId: string;
      if (editingPayment) {
        await paymentApi.update(projectId, editingPayment.id, {
          payment_type: formData.payment_type,
          description: formData.description || null,
          amount: parseFloat(formData.amount),
          authorized_by: formData.authorized_by || null,
          milestone_id: formData.payment_type === 'milestone' ? (formData.milestone_id || null) : null,
        });
        paymentId = editingPayment.id;
      } else {
        const result = await paymentApi.create(projectId, {
          payment_type: formData.payment_type,
          description: formData.description || undefined,
          amount: parseFloat(formData.amount),
          authorized_by: formData.authorized_by || undefined,
          milestone_id: formData.payment_type === 'milestone' ? (formData.milestone_id || undefined) : undefined,
        });
        paymentId = result.payment.id;
      }
      for (const file of attachments) {
        await paymentApi.uploadDocument(projectId, paymentId, file, 'other');
      }
      setShowForm(false);
      resetForm();
      fetchPayments();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to save payment');
    } finally {
      setSubmitting(false);
    }
  };

  const openActionDialog = (payment: ProjectPayment, mode: 'confirm' | 'approve') => {
    setActionDialog({ payment, mode });
    setActionNotes('');
    setActionError(null);
  };

  const handleActionSubmit = async () => {
    if (!actionDialog) return;
    if (!actionNotes.trim()) {
      setActionError('Please provide a note before submitting.');
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      if (actionDialog.mode === 'confirm') {
        await paymentApi.confirmPayment(projectId, actionDialog.payment.id, actionNotes.trim());
      } else {
        await paymentApi.approvePayment(projectId, actionDialog.payment.id, actionNotes.trim());
      }
      setActionDialog(null);
      fetchPayments();
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Action failed');
    } finally {
      setSubmitting(false);
    }
  };

  const openPayDialog = (payment: ProjectPayment, mode: 'request' | 'admin') => {
    setSelectedPayment(payment);
    setPayDialogMode(mode);
    setPayData({ payment_date: new Date().toISOString().split('T')[0], payment_method: 'bank_transfer' });
    setPayFile(null);
    setPayNotes('');
    setShowPayDialog(true);
  };

  const handlePaySubmit = async () => {
    if (!selectedPayment) return;
    if (payDialogMode === 'request' && !payFile) {
      setError('Please attach a supporting document before submitting.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      if (payDialogMode === 'request') {
        await paymentApi.requestMarkPaid(projectId, selectedPayment.id, payData.payment_date, payData.payment_method, payFile ?? undefined);
      } else {
        if (!payNotes.trim()) {
          setError('A note is required when marking a payment as paid.');
          setSubmitting(false);
          return;
        }
        await paymentApi.adminMarkPaid(projectId, selectedPayment.id, payData.payment_date, payData.payment_method, payNotes.trim());
      }
      setShowPayDialog(false);
      setSelectedPayment(null);
      fetchPayments();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to process payment');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async () => {
    if (!cancelPaymentId) return;
    setCancellingPayment(true);
    try {
      await paymentApi.cancel(projectId, cancelPaymentId);
      setCancelPaymentId(null);
      fetchPayments();
    } catch (err: any) {
      console.error('Failed to cancel payment:', err);
    } finally {
      setCancellingPayment(false);
    }
  };

  const handleFileUpload = async (paymentId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await paymentApi.uploadDocument(projectId, paymentId, file, 'other');
      fetchDocuments(paymentId);
    } catch (err: any) {
      console.error('Failed to upload document:', err);
    }
  };

  const formatCurrency = (amount: number) => {
    return 'Ksh ' + new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const totalAmount = payments.reduce((sum, p) => sum + Number(p.amount), 0);
  const paidAmount = payments.filter(p => p.status === 'paid').reduce((sum, p) => sum + Number(p.amount), 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-32">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-medium">Payments</h3>
          <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted-foreground mt-1">
            <span>Total: {formatCurrency(totalAmount)}</span>
            <span>Paid: {formatCurrency(paidAmount)}</span>
            <span>Pending: {formatCurrency(totalAmount - paidAmount)}</span>
          </div>
        </div>
        {isProjectActive && isFinanceController && (
          <Button size="sm" onClick={() => { resetForm(); setShowForm(true); }} className="gap-1 self-start sm:self-auto">
            <Plus className="h-4 w-4" />
            Record Payment
          </Button>
        )}
      </div>

      {payments.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-32 text-center border rounded-lg">
          <Banknote className="h-8 w-8 text-muted-foreground mb-2" />
          <p className="text-sm text-muted-foreground">No payment records yet</p>
        </div>
      ) : (
        <div className="rounded-lg border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b bg-muted/50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-500">Payment #</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-500">Type</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-500">Description</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-slate-500">Amount</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-500">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-500">Date</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-slate-500">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {payments.map((payment) => (
                  <tr key={payment.id} className="hover:bg-muted/50">
                    <td className="px-4 py-3 font-mono text-sm">{payment.payment_number}</td>
                    <td className="px-4 py-3 text-sm">
                      <p>{paymentTypeLabels[payment.payment_type]}</p>
                      {payment.milestone_title && (
                        <p className="text-xs text-slate-400 truncate max-w-[120px]">{payment.milestone_title}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm max-w-[200px] truncate">{payment.description || '-'}</td>
                    <td className="px-4 py-3 text-sm text-right font-medium">{formatCurrency(Number(payment.amount))}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${paymentStatusColors[payment.status].bg} ${paymentStatusColors[payment.status].text}`}>
                        {paymentStatusLabels[payment.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {formatDate(payment.payment_date)}
                      {payment.payment_method && (
                        <div className="text-xs text-muted-foreground">{paymentMethodLabels[payment.payment_method]}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <PaymentActions 
                        payment={payment}
                        isPM={isPM}
                        isAdmin={isAdmin}
                        isFinanceController={isFinanceController}
                        isProjectActive={isProjectActive}
                        expandedId={expandedId}
                        onConfirm={() => openActionDialog(payment, 'confirm')}
                        onApprove={() => openActionDialog(payment, 'approve')}
                        onRequestPayment={() => openPayDialog(payment, 'request')}
                        onMarkAsPaid={() => openPayDialog(payment, 'admin')}
                        onCancel={() => setCancelPaymentId(payment.id)}
                        onEdit={() => handleEdit(payment)}
                        onToggleDocs={() => {
                          if (expandedId === payment.id) {
                            setExpandedId(null);
                          } else {
                            setExpandedId(payment.id);
                            fetchDocuments(payment.id);
                          }
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {expandedId && (
            <div className="border-t p-4 bg-muted/20">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-medium">Supporting Documents</h4>
                {isProjectActive && payments.find(p => p.id === expandedId)?.status !== 'cancelled' && (
                  <label className="cursor-pointer">
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => handleFileUpload(expandedId, e)}
                    />
                    <span className="inline-flex items-center gap-1 text-sm text-main hover:underline cursor-pointer">
                      <Upload className="h-4 w-4" />
                      Upload
                    </span>
                  </label>
                )}
              </div>
              {(paymentDocs[expandedId] || []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No documents uploaded yet.</p>
              ) : (
                <div className="space-y-2">
                  {(paymentDocs[expandedId] || []).map(doc => {
                    const filename = doc.file_path.split('/').pop() || 'document';
                    return (
                      <div key={doc.id} className="flex items-center gap-2 p-2 bg-background rounded border group/doc">
                        <FileText className="h-4 w-4 text-muted-foreground" />
                        <span className="flex-1 text-sm truncate">{doc.file_name}</span>
                        <span className="text-xs text-muted-foreground">{doc.document_type}</span>
                        <div className="flex items-center gap-1">
                          <a
                            href={fileApi.getPaymentFileUrl(expandedId, filename)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 text-main hover:bg-slate-100 rounded transition-colors"
                            title="Download"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>

                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Create/Edit Payment Dialog */}
      <Dialog open={showForm} onOpenChange={(open) => { setShowForm(open); if (!open) resetForm(); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingPayment ? 'Edit Payment' : 'Record Payment'}</DialogTitle>
            <DialogDescription>
              {editingPayment ? 'Update payment details' : 'Record a new payment for this project'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            {error && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-600 text-sm">
                <AlertCircle className="h-4 w-4" />{error}
              </div>
            )}
            <div>
              <label className="text-sm font-medium mb-1.5 block">Payment Type</label>
              <select
                value={formData.payment_type}
                onChange={(e) => setFormData({ ...formData, payment_type: e.target.value as PaymentType, milestone_id: '' })}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="milestone">Milestone</option>
                <option value="advance">Advance</option>
                <option value="final">Final</option>
              </select>
            </div>
            {formData.payment_type === 'milestone' && milestones.length > 0 && (
              <div>
                <label className="text-sm font-medium mb-1.5 block">
                  Link to Milestone <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <select
                  value={formData.milestone_id}
                  onChange={(e) => setFormData({ ...formData, milestone_id: e.target.value })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="">— no milestone —</option>
                  {milestones.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.title}{m.status === 'completed' ? ' ✓' : m.status === 'in_progress' ? ' (in progress)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="text-sm font-medium mb-1.5 block">Amount</label>
              <div className="relative">
                <Banknote className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  type="number"
                  step="0.01"
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  placeholder="0.00"
                  className="pl-9"
                />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Description</label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Payment description..."
                rows={3}
                className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            <FileUploadField files={attachments} onChange={setAttachments} label="Supporting Documents *" />
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => { setShowForm(false); resetForm(); }}>Cancel</Button>
              <Button onClick={handleSubmit} disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                {editingPayment ? 'Update' : 'Record'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Pay Dialog (request-paid or admin mark-paid) */}
      {/* Confirm / Approve dialog */}
      <Dialog open={!!actionDialog} onOpenChange={(open) => { if (!open) { setActionDialog(null); setActionNotes(''); setActionError(null); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{actionDialog?.mode === 'confirm' ? 'Confirm Payment' : 'Approve Payment'}</DialogTitle>
            <DialogDescription>
              {actionDialog?.mode === 'confirm'
                ? `Confirm the details of ${actionDialog.payment.payment_number} are correct before it proceeds to admin approval.`
                : `Approve ${actionDialog?.payment.payment_number} so the Finance Controller can submit the payment request.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            {actionError && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-600 text-sm">
                <AlertCircle className="h-4 w-4 shrink-0" />{actionError}
              </div>
            )}
            <div>
              <label className="text-sm font-medium mb-1.5 block">
                {actionDialog?.mode === 'confirm' ? 'Confirmation Note' : 'Approval Note'}
                <span className="text-red-500 ml-1">*</span>
              </label>
              <textarea
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[80px] resize-none focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder={actionDialog?.mode === 'confirm'
                  ? 'e.g. Payment details verified and match the contract terms…'
                  : 'e.g. Approved as per budget allocation for Q1…'}
                value={actionNotes}
                onChange={(e) => setActionNotes(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => setActionDialog(null)}>Cancel</Button>
              <Button onClick={handleActionSubmit} disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
                {actionDialog?.mode === 'confirm' ? 'Confirm Payment' : 'Approve Payment'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showPayDialog} onOpenChange={(open) => { setShowPayDialog(open); if (!open) { setSelectedPayment(null); setError(null); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{payDialogMode === 'request' ? 'Submit Payment Request' : 'Mark Payment as Paid'}</DialogTitle>
            <DialogDescription>
              {payDialogMode === 'request'
                ? `Submit payment details for ${selectedPayment?.payment_number}`
                : `Confirm final payment for ${selectedPayment?.payment_number}`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            {error && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-600 text-sm">
                <AlertCircle className="h-4 w-4" />{error}
              </div>
            )}
            <div>
              <label className="text-sm font-medium mb-1.5 block">Payment Date</label>
              <Input
                type="date"
                value={payData.payment_date}
                onChange={(e) => setPayData({ ...payData, payment_date: e.target.value })}
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Payment Method</label>
              <select
                value={payData.payment_method}
                onChange={(e) => setPayData({ ...payData, payment_method: e.target.value as PaymentMethod })}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cheque">Cheque</option>
                <option value="mpesa">M-Pesa</option>
                <option value="cash">Cash</option>
              </select>
            </div>
            {payDialogMode === 'admin' && (
              <div>
                <label className="text-sm font-medium mb-1.5 block">
                  Note <span className="text-red-500">*</span>
                </label>
                <textarea
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[70px] resize-none focus:outline-none focus:ring-2 focus:ring-ring"
                  placeholder="e.g. Payment confirmed via bank transfer ref #12345…"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                />
              </div>
            )}
            {payDialogMode === 'request' && (
              <div>
                <label className="text-sm font-medium mb-1.5 block">
                  Supporting Document <span className="text-slate-400 font-normal">(required)</span>
                </label>
                <label className="flex items-center gap-3 w-full cursor-pointer rounded-md border border-dashed border-slate-300 bg-slate-50 px-4 py-3 hover:bg-slate-100 transition-colors">
                  <Paperclip className="h-4 w-4 text-slate-400 shrink-0" />
                  <span className="text-sm text-slate-500 truncate">
                    {payFile ? payFile.name : 'Click to attach payment document…'}
                  </span>
                  <input
                    type="file"
                    className="sr-only"
                    accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                    onChange={(e) => setPayFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
            )}
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => { setShowPayDialog(false); setSelectedPayment(null); }}>Cancel</Button>
              <Button onClick={handlePaySubmit} disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
                {payDialogMode === 'request' ? 'Submit Request' : 'Confirm Paid'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!cancelPaymentId}
        onOpenChange={(open) => { if (!open) setCancelPaymentId(null); }}
        title="Cancel Payment"
        description="Are you sure you want to cancel this payment? This cannot be undone."
        confirmLabel="Cancel Payment"
        variant="destructive"
        onConfirm={handleCancel}
        loading={cancellingPayment}
      />


    </div>
  );
}
