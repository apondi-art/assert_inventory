'use client';

import { useEffect, useState } from 'react';
import { Plus, FileText, Clock, CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { requisitionApi, departmentApi } from '@/lib/api';
import { Requisition, Department } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import {
  RequisitionTable,
  RequisitionForm,
  RequisitionView,
  ReviewModal,
  ApproveModal,
  FinanceActionModal,
  MarkCompleteModal,
  AssignReviewerModal,
} from '@/components/requisitions';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/Dialog';

export default function UserRequisitionsPage() {
  const { user, isInitiator, isOfficer, isFinanceController, isAdmin, isDeptHead } = useAuth();
  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const [viewRequisition, setViewRequisition] = useState<Requisition | null>(null);
  const [isViewOpen, setIsViewOpen] = useState(false);

  const [selectedRequisition, setSelectedRequisition] = useState<Requisition | null>(null);
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [isApproveOpen, setIsApproveOpen] = useState(false);
  const [isFinanceActionOpen, setIsFinanceActionOpen] = useState(false);
  const [isMarkCompleteOpen, setIsMarkCompleteOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);

  const [isAssignReviewerOpen, setIsAssignReviewerOpen] = useState(false);

  type UserRole = 'initiator' | 'officer' | 'finance_controller' | 'dept_head' | 'admin';

  const getUserRoles = (): UserRole[] => {
    const roles: UserRole[] = [];
    if (user?.role === 'dept_head') roles.push('dept_head');
    if (user?.role === 'admin') roles.push('admin');
    for (const role of user?.staffRoles ?? []) {
      if (role === 'INITIATOR') roles.push('initiator');
      else if (role === 'OFFICER') roles.push('officer');
      else if (role === 'FINANCE_CONTROLLER') roles.push('finance_controller');
    }
    return roles;
  };

  const userRoles = getUserRoles();
  const showActions = isInitiator || isOfficer || isAdmin || isFinanceController || isDeptHead;

  const fetchRequisitions = async () => {
    try {
      const data = await requisitionApi.list();
      setRequisitions(data.requisitions);
    } catch (err) {
      console.error('Failed to fetch requisitions:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchDepartments = async () => {
    try {
      const data = await departmentApi.list();
      setDepartments(data.departments);
    } catch (err) {
      console.error('Failed to fetch departments:', err);
    }
  };

  useEffect(() => { fetchRequisitions(); fetchDepartments(); }, []);

  const handleSuccess = () => { setIsDialogOpen(false); fetchRequisitions(); };
  const handleView = (req: Requisition) => { setViewRequisition(req); setIsViewOpen(true); };
  const handleAssignReviewer = async (officerId: string) => { if (!selectedRequisition) return; await requisitionApi.assignReviewer(selectedRequisition.id, officerId); fetchRequisitions(); };
  const handleSubmit = async (req: Requisition) => { await requisitionApi.submit(req.id); fetchRequisitions(); };
  const handleReviewAccept = async (reason: string) => { if (!selectedRequisition) return; await requisitionApi.review(selectedRequisition.id, reason); fetchRequisitions(); };
  const handleReviewReject = async (reason: string) => { if (!selectedRequisition) return; await requisitionApi.rejectReview(selectedRequisition.id, reason); fetchRequisitions(); };
  const handleApprove = async (reason: string) => { if (!selectedRequisition) return; await requisitionApi.approve(selectedRequisition.id, reason); fetchRequisitions(); };
  const handleReject = async (reason: string) => { if (!selectedRequisition) return; await requisitionApi.reject(selectedRequisition.id, reason); fetchRequisitions(); };
  const handleFinanceAccept = async (reason: string) => { if (!selectedRequisition) return; await requisitionApi.financeAction(selectedRequisition.id, 'submit_for_approval', reason); fetchRequisitions(); };
  const handleFinanceReject = async (reason: string) => { if (!selectedRequisition) return; await requisitionApi.financeAction(selectedRequisition.id, 'reject', reason); fetchRequisitions(); };
  const handleMarkComplete = async (reason: string, files: string) => { if (!selectedRequisition) return; await requisitionApi.financeAction(selectedRequisition.id, 'mark_complete', reason, files); fetchRequisitions(); };
  const handleEdit = (req: Requisition) => { setSelectedRequisition(req); setIsEditOpen(true); };
  const handleEditSuccess = () => { setIsEditOpen(false); setSelectedRequisition(null); fetchRequisitions(); };

  const pending = requisitions.filter(r => ['initiated', 'submitted', 'reviewed', 'pending_approval'].includes(r.status)).length;
  const awarded = requisitions.filter(r => r.status === 'awarded').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-xl font-semibold text-slate-900">Requisitions</h1>
          {isInitiator && (
            <Button size="sm" onClick={() => setIsDialogOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              New Requisition
            </Button>
          )}
        </div>
        <p className="text-sm text-slate-500 mt-0.5">View and manage your department requisitions</p>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card-surface p-5 flex items-center gap-3">
          <div className="rounded-lg bg-main/10 p-2 shrink-0">
            <FileText className="h-4 w-4 text-main" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">Total</p>
              <p className="text-2xl font-bold text-slate-900">{requisitions.length}</p>
            </div>
          </div>
        </div>
        <div className="card-surface p-5 flex items-center gap-3">
          <div className="rounded-lg bg-amber-50 p-2 shrink-0">
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">Pending</p>
              <p className="text-2xl font-bold text-slate-900">{pending}</p>
            </div>
          </div>
        </div>
        <div className="card-surface p-5 flex items-center gap-3">
          <div className="rounded-lg bg-violet-50 p-2 shrink-0">
            <CheckCircle2 className="h-4 w-4 text-violet-600" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">Awarded</p>
              <p className="text-2xl font-bold text-slate-900">{awarded}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Table */}
      <Card>
        <CardContent className="pt-5">
          <RequisitionTable
            requisitions={requisitions}
            loading={loading}
            showDepartment={false}
            showActions={showActions}
            userRole={userRoles}
            onView={handleView}
            onEdit={isInitiator ? handleEdit : undefined}
            onSubmit={isInitiator ? handleSubmit : undefined}
            onReview={isOfficer ? (req) => { setSelectedRequisition(req); setIsReviewOpen(true); } : undefined}
            onAssignReviewer={isDeptHead ? (req) => { setSelectedRequisition(req); setIsAssignReviewerOpen(true); } : undefined}
            onApprove={isAdmin ? (req) => { setSelectedRequisition(req); setIsApproveOpen(true); } : undefined}
            onFinanceAction={isFinanceController ? (req) => { setSelectedRequisition(req); setIsFinanceActionOpen(true); } : undefined}
            onMarkComplete={isFinanceController ? (req) => { setSelectedRequisition(req); setIsMarkCompleteOpen(true); } : undefined}
          />
        </CardContent>
      </Card>

      {/* Dialogs */}
      <RequisitionView requisition={viewRequisition} open={isViewOpen} onOpenChange={setIsViewOpen} />

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-lg" onClose={() => setIsDialogOpen(false)}>
          <DialogHeader>
            <DialogTitle>New Requisition</DialogTitle>
            <DialogDescription>Fill in the details to create a new requisition</DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <RequisitionForm departments={departments} onSuccess={handleSuccess} onCancel={() => setIsDialogOpen(false)} />
          </div>
        </DialogContent>
      </Dialog>

      {isInitiator && selectedRequisition && (
        <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
          <DialogContent className="max-w-lg" onClose={() => setIsEditOpen(false)}>
            <DialogHeader>
              <DialogTitle>Edit Requisition</DialogTitle>
              <DialogDescription>Update the requisition details</DialogDescription>
            </DialogHeader>
            <div className="mt-4">
              <RequisitionForm departments={departments} onSuccess={handleEditSuccess} onCancel={() => setIsEditOpen(false)} initialData={selectedRequisition} />
            </div>
          </DialogContent>
        </Dialog>
      )}

      {isOfficer && <ReviewModal open={isReviewOpen} onOpenChange={setIsReviewOpen} onAccept={handleReviewAccept} onReject={handleReviewReject} />}
      {isDeptHead && selectedRequisition && (
        <AssignReviewerModal
          departmentId={selectedRequisition.department_id}
          initiatorId={selectedRequisition.requested_by}
          open={isAssignReviewerOpen}
          onOpenChange={setIsAssignReviewerOpen}
          onAssign={handleAssignReviewer}
        />
      )}
      {isAdmin && (
        <>
          <ApproveModal open={isApproveOpen} onOpenChange={setIsApproveOpen} onApprove={handleApprove} onReject={handleReject} />
        </>
      )}
      {isFinanceController && (
        <>
          <FinanceActionModal open={isFinanceActionOpen} onOpenChange={setIsFinanceActionOpen} onAccept={handleFinanceAccept} onReject={handleFinanceReject} />
          <MarkCompleteModal open={isMarkCompleteOpen} onOpenChange={setIsMarkCompleteOpen} onSubmit={handleMarkComplete} />
        </>
      )}
    </div>
  );
}
