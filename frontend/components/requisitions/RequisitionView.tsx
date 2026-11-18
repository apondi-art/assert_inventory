'use client';

import { useEffect, useState } from 'react';
import { Requisition, RequisitionAudit } from '@/lib/types';
import { requisitionApi } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { 
  FileText, 
  Package, 
  Hash, 
  Banknote, 
  AlignLeft, 
  Building2,
  User,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  PlayCircle,
  Eye,
  ArrowRight,
} from 'lucide-react';

interface RequisitionViewProps {
  requisition: Requisition | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const statusConfig: Record<string, { bg: string; text: string; icon: React.ReactNode; label: string }> = {
  pending: { bg: 'bg-yellow-100', text: 'text-yellow-800', icon: <Clock className="h-4 w-4" />, label: 'Pending' },
  reviewed: { bg: 'bg-blue-100', text: 'text-blue-800', icon: <Eye className="h-4 w-4" />, label: 'Reviewed' },
  approved: { bg: 'bg-green-100', text: 'text-green-800', icon: <CheckCircle2 className="h-4 w-4" />, label: 'Approved' },
  rejected: { bg: 'bg-red-100', text: 'text-red-800', icon: <XCircle className="h-4 w-4" />, label: 'Rejected' },
  awarded: { bg: 'bg-purple-100', text: 'text-purple-800', icon: <PlayCircle className="h-4 w-4" />, label: 'Awarded' },
  implementation: { bg: 'bg-indigo-100', text: 'text-indigo-800', icon: <PlayCircle className="h-4 w-4" />, label: 'In Implementation' },
  completed: { bg: 'bg-emerald-100', text: 'text-emerald-800', icon: <CheckCircle2 className="h-4 w-4" />, label: 'Completed' },
};

const actionLabels: Record<string, string> = {
  CREATED: 'Created Requisition',
  REVIEWED: 'Reviewed',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  IMPLEMENTATION_STARTED: 'Started Implementation',
  IMPLEMENTATION_COMPLETED: 'Implementation Completed',
  FINANCE_ACCEPTED: 'Finance Accepted',
  FINANCE_REJECTED: 'Finance Rejected',
};

export function RequisitionView({ requisition, open, onOpenChange }: RequisitionViewProps) {
  const [audit, setAudit] = useState<RequisitionAudit[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  useEffect(() => {
    if (open && requisition) {
      setLoadingAudit(true);
      requisitionApi.getAuditTrail(requisition.id)
        .then((res) => setAudit(res.audit))
        .catch((err) => console.error('Failed to fetch audit:', err))
        .finally(() => setLoadingAudit(false));
    }
  }, [open, requisition]);

  if (!requisition) return null;

  const status = statusConfig[requisition.status] || statusConfig.pending;

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <FileText className="h-5 w-5" />
            Requisition Details
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 mt-4">
          {/* Header Info */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-xl font-bold">{requisition.requisition_number}</h3>
              <p className="text-sm text-muted-foreground">Created {formatDate(requisition.created_at)}</p>
            </div>
            <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${status.bg} ${status.text}`}>
              {status.icon}
              {status.label}
            </span>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-muted/30 rounded-lg">
            <div className="flex items-start gap-2">
              <Building2 className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Department</p>
                <p className="text-sm font-medium">{requisition.department_name || '-'}</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <User className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Requested By</p>
                <p className="text-sm font-medium">{requisition.requested_by_name || '-'}</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Package className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Item</p>
                <p className="text-sm font-medium">{requisition.item_description}</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Hash className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Quantity</p>
                <p className="text-sm font-medium">{requisition.quantity} {requisition.unit}</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Banknote className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Estimated Budget</p>
                <p className="text-sm font-medium">Ksh {Number(requisition.estimated_budget).toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Last Updated</p>
                <p className="text-sm font-medium">{formatDate(requisition.updated_at)}</p>
              </div>
            </div>
          </div>

          {/* Justification */}
          <div>
            <h4 className="text-sm font-medium flex items-center gap-2 mb-2">
              <AlignLeft className="h-4 w-4" />
              Justification
            </h4>
            <p className="text-sm text-muted-foreground p-3 bg-muted/30 rounded-lg">
              {requisition.justification}
            </p>
          </div>

          {/* Approval/Review Info */}
          {(requisition.approved_by_name || requisition.reviewed_by_name) && (
            <div className="space-y-3">
              {requisition.reviewed_by_name && (
                <div className="flex items-start gap-2 p-3 bg-blue-50 rounded-lg">
                  <Eye className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-blue-600">Reviewed by {requisition.reviewed_by_name}</p>
                    <p className="text-sm text-blue-800">{formatDate(requisition.reviewed_at)}</p>
                    {requisition.reviewed_reason && (
                      <p className="text-xs text-blue-600 mt-1">Reason: {requisition.reviewed_reason}</p>
                    )}
                  </div>
                </div>
              )}
              {requisition.approved_by_name && (
                <div className="flex items-start gap-2 p-3 bg-green-50 rounded-lg">
                  <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm text-green-800">Approved by {requisition.approved_by_name}</p>
                  </div>
                </div>
              )}
              {requisition.status === 'rejected' && requisition.rejection_reason && (
                <div className="flex items-start gap-2 p-3 bg-red-50 rounded-lg">
                  <XCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm text-red-800">Rejected</p>
                    <p className="text-xs text-red-600">Reason: {requisition.rejection_reason}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Implementation Info */}
          {requisition.implementation_started_by_name && (
            <div className="flex items-start gap-2 p-3 bg-purple-50 rounded-lg">
              <PlayCircle className="h-4 w-4 text-purple-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm text-purple-800">Implementation started by {requisition.implementation_started_by_name}</p>
                <p className="text-xs text-purple-600">{formatDate(requisition.implementation_started_at)}</p>
              </div>
            </div>
          )}

          {/* Implementation Completion Info */}
          {requisition.implementation_completed_by_name && (
            <div className="flex items-start gap-2 p-3 bg-emerald-50 rounded-lg">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm text-emerald-800">Implementation completed by {requisition.implementation_completed_by_name}</p>
                <p className="text-xs text-emerald-600">{formatDate(requisition.implementation_completed_at)}</p>
                {requisition.implementation_completion_reason && (
                  <p className="text-xs text-emerald-600 mt-1">Reason: {requisition.implementation_completion_reason}</p>
                )}
              </div>
            </div>
          )}

          {/* Finance Info */}
          {requisition.finance_action && (
            <div className={`flex items-start gap-2 p-3 rounded-lg ${requisition.finance_action === 'submit_for_approval' ? 'bg-green-50' : 'bg-red-50'}`}>
              {requisition.finance_action === 'submit_for_approval' ? (
                <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              )}
              <div>
                <p className={`text-sm ${requisition.finance_action === 'submit_for_approval' ? 'text-green-800' : 'text-red-800'}`}>
                  Finance {requisition.finance_action === 'submit_for_approval' ? 'Accepted' : 'Rejected'} by {requisition.finance_action_by_name}
                </p>
                {requisition.finance_reason && (
                  <p className={`text-xs ${requisition.finance_action === 'submit_for_approval' ? 'text-green-600' : 'text-red-600'}`}>
                    Reason: {requisition.finance_reason}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Audit Trail */}
          <div>
            <h4 className="text-sm font-medium flex items-center gap-2 mb-3">
              <Clock className="h-4 w-4" />
              Activity Timeline
            </h4>
            {loadingAudit ? (
              <p className="text-sm text-muted-foreground">Loading...</p>
            ) : audit.length === 0 ? (
              <p className="text-sm text-muted-foreground">No activity yet</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {audit.map((item) => (
                  <div key={item.id} className="flex items-start gap-3 p-2 border-l-2 border-muted">
                    <ArrowRight className="h-4 w-4 text-muted-foreground mt-0.5" />
                    <div className="flex-1">
                      <p className="text-sm font-medium">{actionLabels[item.action] || item.action}</p>
                      <p className="text-xs text-muted-foreground">
                        by {item.performed_by_name || item.performed_by} • {formatDate(item.performed_at)}
                      </p>
                      {item.details && (item.details as any).reason && (
                        <p className="text-xs text-muted-foreground mt-1">
                          Reason: {(item.details as any).reason}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
