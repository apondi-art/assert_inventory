'use client';

import { useState } from 'react';
import { Requisition, RequisitionStatus } from '@/lib/types';
import { Search, FileText, Eye, Pencil, CheckCircle2, Banknote, Send, Play, UserCheck } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { MobileActionMenu, ActionItem } from '@/components/ui/MobileActionMenu';

interface RequisitionTableProps {
  requisitions: Requisition[];
  loading?: boolean;
  showDepartment?: boolean;
  showActions?: boolean;
  userRole?: ('initiator' | 'officer' | 'implementation_officer' | 'finance_controller' | 'admin' | 'dept_head')[];
  onView?: (req: Requisition) => void;
  onEdit?: (req: Requisition) => void;
  onSubmit?: (req: Requisition) => void;
  onReview?: (req: Requisition) => void;
  onApprove?: (req: Requisition) => void;
  onStartImplementation?: (req: Requisition) => void;
  onFinanceAction?: (req: Requisition) => void;
  onMarkComplete?: (req: Requisition) => void;
  onAssignReviewer?: (req: Requisition) => void;
}

const STATUS: Record<RequisitionStatus, { dot: string; bg: string; text: string; label: string }> = {
  initiated:        { dot: 'bg-gray-400',   bg: 'bg-gray-50',    text: 'text-gray-700',   label: 'Initiated'        },
  submitted:        { dot: 'bg-blue-400',   bg: 'bg-blue-50',    text: 'text-blue-700',   label: 'Submitted'        },
  reviewed:         { dot: 'bg-yellow-400', bg: 'bg-yellow-50',  text: 'text-yellow-700', label: 'Reviewed'         },
  pending_approval: { dot: 'bg-orange-400', bg: 'bg-orange-50',  text: 'text-orange-700', label: 'Pending Approval' },
  rejected:         { dot: 'bg-red-400',    bg: 'bg-red-50',     text: 'text-red-700',    label: 'Rejected'         },
  awarded:          { dot: 'bg-violet-400', bg: 'bg-violet-50',  text: 'text-violet-700', label: 'Awarded'          },
  implementation:   { dot: 'bg-indigo-400', bg: 'bg-indigo-50',  text: 'text-indigo-700', label: 'Implementation'   },
  completed:        { dot: 'bg-green-400',  bg: 'bg-green-50',   text: 'text-green-700',  label: 'Completed'        },
};

function fmtDate(d: string | Date) {
  return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' });
}

function fmtBudget(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return n.toLocaleString();
}

export function RequisitionTable({
  requisitions,
  loading = false,
  showDepartment = false,
  showActions = true,
  userRole,
  onView,
  onEdit,
  onSubmit,
  onReview,
  onApprove,
  onStartImplementation,
  onFinanceAction,
  onMarkComplete,
  onAssignReviewer,
}: RequisitionTableProps) {
  const [q, setQ] = useState('');

  const filtered = requisitions.filter(r =>
    r.requisition_number.toLowerCase().includes(q.toLowerCase()) ||
    r.item_description.toLowerCase().includes(q.toLowerCase()) ||
    (showDepartment && r.department_name?.toLowerCase().includes(q.toLowerCase())) ||
    r.requested_by_name?.toLowerCase().includes(q.toLowerCase())
  );

  const getActions = (req: Requisition): ActionItem[] => {
    const a: ActionItem[] = [];

    if (onView)
      a.push({ key: 'view', icon: <Eye className="h-4 w-4" />, label: 'View', onClick: () => onView(req), variant: 'default' });

    // Initiator actions
    if (userRole?.includes('initiator')) {
      // Can edit in initiated or rejected status
      if (onEdit && (req.status === 'initiated' || req.status === 'rejected'))
        a.push({ key: 'edit', icon: <Pencil className="h-4 w-4" />, label: 'Edit', onClick: () => onEdit(req), variant: 'default' });

      // Can submit from initiated or rejected
      if (onSubmit && (req.status === 'initiated' || req.status === 'rejected'))
        a.push({ key: 'submit', icon: <Send className="h-4 w-4" />, label: 'Submit', onClick: () => onSubmit(req), variant: 'primary' });
    }

    // Reviewer actions
    if (userRole?.includes('officer')) {
      // Show review button if user is the assigned reviewer
      if (onReview && req.status === 'submitted' && req.assigned_reviewer_id)
        a.push({ key: 'review', icon: <Eye className="h-4 w-4" />, label: 'Review', onClick: () => onReview(req), variant: 'primary' });
    }

    // Dept Head actions
    if (userRole?.includes('dept_head')) {
      // Can assign reviewer for submitted requisitions that don't have one assigned
      if (onAssignReviewer && req.status === 'submitted' && !req.assigned_reviewer_id)
        a.push({ key: 'assign', icon: <UserCheck className="h-4 w-4" />, label: 'Assign Reviewer', onClick: () => onAssignReviewer(req), variant: 'primary' });
    }

    // Finance Controller actions
    if (userRole?.includes('finance_controller')) {
      if (onFinanceAction && req.status === 'reviewed')
        a.push({ key: 'finance', icon: <Banknote className="h-4 w-4" />, label: 'Finance Review', onClick: () => onFinanceAction(req), variant: 'success' });
    }

    // Admin actions (as approver)
    if (userRole?.includes('admin')) {
      if (onApprove && req.status === 'pending_approval')
        a.push({ key: 'approve', icon: <CheckCircle2 className="h-4 w-4" />, label: 'Approve/Reject', onClick: () => onApprove(req), variant: 'success' });
    }

    // Implementation actions
    if (onStartImplementation && req.status === 'awarded' && userRole?.includes('implementation_officer'))
      a.push({ key: 'start', icon: <Play className="h-4 w-4" />, label: 'Start Implementation', onClick: () => onStartImplementation(req), variant: 'info' });

    if (onMarkComplete && req.status === 'implementation' && userRole?.includes('finance_controller'))
      a.push({ key: 'complete', icon: <CheckCircle2 className="h-4 w-4" />, label: 'Mark Complete', onClick: () => onMarkComplete(req), variant: 'success' });

    return a;
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-9 w-64 animate-pulse rounded-lg bg-slate-100" />
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-100" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Search */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative max-w-xs flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search requisitions…"
            className="pl-9"
            value={q}
            onChange={e => setQ(e.target.value)}
          />
        </div>
        <span className="shrink-0 text-xs text-slate-400">
          {filtered.length} requisition{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <FileText className="h-10 w-10 text-slate-300 mb-3" />
          <p className="text-sm font-medium text-slate-600">No requisitions found</p>
          <p className="text-xs text-slate-400 mt-1">{q ? 'Try a different search' : 'None yet'}</p>
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Requisition</TableHead>
              {showDepartment && <TableHead>Department</TableHead>}
              <TableHead>Item</TableHead>
              <TableHead className="text-right">Budget</TableHead>
              <TableHead>Requested by</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Date</TableHead>
              {showActions && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map(req => {
              const s = STATUS[req.status];
              const actions = getActions(req);
              return (
                <TableRow key={req.id}>
                  <TableCell className="whitespace-nowrap">
                    <span className="font-mono text-xs font-semibold text-main">{req.requisition_number}</span>
                  </TableCell>
                  {showDepartment && (
                    <TableCell className="whitespace-nowrap">
                      <span className="text-slate-600">{req.department_name || '—'}</span>
                    </TableCell>
                  )}
                  <TableCell className="max-w-[200px]">
                    <p className="truncate font-medium text-slate-800" title={req.item_description}>{req.item_description}</p>
                    <p className="text-xs text-slate-400 mt-0.5 whitespace-nowrap">{req.quantity} {req.unit}</p>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <span className="font-mono text-xs text-slate-700">Ksh {fmtBudget(Number(req.estimated_budget))}</span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className="text-slate-600">{req.requested_by_name || '—'}</span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${s.bg} ${s.text}`} title={req.status === 'rejected' ? req.rejection_reason || req.finance_reason : undefined}>
                      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
                      {s.label}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className="text-xs text-slate-400">{fmtDate(req.created_at)}</span>
                  </TableCell>
                  {showActions && (
                    <TableCell className="text-right">
                      <MobileActionMenu
                        actions={actions}
                        className="opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
                      />
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
