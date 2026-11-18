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
  ApproveModal,
} from '@/components/requisitions';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from '@/components/ui/Dialog';

export default function AdminRequisitionsPage() {
  const { isAdmin } = useAuth();
  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const [viewRequisition, setViewRequisition] = useState<Requisition | null>(null);
  const [isViewOpen, setIsViewOpen] = useState(false);

  const [selectedRequisition, setSelectedRequisition] = useState<Requisition | null>(null);
  const [isApproveOpen, setIsApproveOpen] = useState(false);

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

  useEffect(() => {
    fetchRequisitions();
    fetchDepartments();
  }, []);

  const handleSuccess = () => { setIsDialogOpen(false); fetchRequisitions(); };
  const handleView = (req: Requisition) => { setViewRequisition(req); setIsViewOpen(true); };

  const handleApprove = async (reason: string) => {
    if (!selectedRequisition) return;
    try {
      await requisitionApi.approve(selectedRequisition.id, reason);
      setIsApproveOpen(false);
      setSelectedRequisition(null);
      fetchRequisitions();
    } catch (err) {
      console.error('Failed to approve requisition:', err);
    }
  };

  const handleReject = async (reason: string) => {
    if (!selectedRequisition) return;
    try {
      await requisitionApi.reject(selectedRequisition.id, reason);
      setIsApproveOpen(false);
      setSelectedRequisition(null);
      fetchRequisitions();
    } catch (err) {
      console.error('Failed to reject requisition:', err);
    }
  };

  const pending = requisitions.filter(r => ['initiated', 'submitted', 'reviewed', 'pending_approval'].includes(r.status)).length;
  const awarded = requisitions.filter(r => r.status === 'awarded').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-xl font-semibold text-slate-900">Requisitions</h1>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="mr-1.5 h-4 w-4" />
                New Requisition
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>New Requisition</DialogTitle>
                <DialogDescription>Fill in the details to create a new requisition</DialogDescription>
              </DialogHeader>
              <div className="mt-4">
                <RequisitionForm departments={departments} onSuccess={handleSuccess} onCancel={() => setIsDialogOpen(false)} />
              </div>
            </DialogContent>
          </Dialog>
        </div>
        <p className="text-sm text-slate-500 mt-0.5">Manage all department requisitions</p>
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
            showDepartment
            showActions={isAdmin}
            userRole={['admin']}
            onView={handleView}
            onApprove={isAdmin ? (req) => { setSelectedRequisition(req); setIsApproveOpen(true); } : undefined}
          />
        </CardContent>
      </Card>

      <RequisitionView requisition={viewRequisition} open={isViewOpen} onOpenChange={setIsViewOpen} />

      {isAdmin && (
        <>
          <ApproveModal
            open={isApproveOpen}
            onOpenChange={setIsApproveOpen}
            onApprove={handleApprove}
            onReject={handleReject}
          />
        </>
      )}
    </div>
  );
}
