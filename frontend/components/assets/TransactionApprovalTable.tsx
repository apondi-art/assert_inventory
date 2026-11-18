'use client';

import { useState } from 'react';
import { AssetTransaction, AssetTransactionType } from '../../lib/types';
import { assetApi } from '../../lib/api/asset.api';
import { Button } from '../ui/Button';
import { ActionWithReasonDialog } from '../ui/ActionWithReasonDialog';
import {
  ArrowRight,
  CheckCircle2,
  XCircle,
  User,
  AlertTriangle,
  ShieldCheck,
  PlayCircle,
  Lock,
} from 'lucide-react';
import { format } from 'date-fns';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/Table';

interface TransactionApprovalTableProps {
  transactions: AssetTransaction[];
  onRefresh: () => void;
  mode?: 'admin_approve' | 'execute' | 'admin_close' | 'admin';
}

export const TransactionApprovalTable: React.FC<TransactionApprovalTableProps> = ({
  transactions,
  onRefresh,
  mode = 'review',
}) => {
  const [selectedTx, setSelectedTx] = useState<AssetTransaction | null>(null);
  const [actionType, setActionType] = useState<'admin_approve' | 'admin_reject' | 'execute' | 'admin_close' | null>(null);

  const handleAction = async (notes: string) => {
    if (!selectedTx || !actionType) return;
    if (actionType === 'admin_approve') {
      await assetApi.adminApproveTransaction(selectedTx.id, notes);
    } else if (actionType === 'admin_reject') {
      await assetApi.adminRejectTransaction(selectedTx.id, notes);
    } else if (actionType === 'execute') {
      await assetApi.executeTransaction(selectedTx.id);
    } else if (actionType === 'admin_close') {
      await assetApi.closeTransaction(selectedTx.id);
    }
    onRefresh();
  };

  const getTypeStyles = (type: AssetTransactionType) => {
    switch (type) {
      case 'transfer': return 'bg-blue-100 text-blue-700';
      case 'disposal': return 'bg-red-100 text-red-700';
      case 'lease': return 'bg-purple-100 text-purple-700';
      case 'retirement': return 'bg-slate-100 text-slate-700';
    }
  };

  const getHeaderLabel = () => {
    switch (mode) {
      case 'admin': return <><ShieldCheck className="h-4 w-4 text-main" /> Transaction Queue</>;
      case 'admin_approve': return <><ShieldCheck className="h-4 w-4 text-main" /> Transactions Awaiting Admin Approval</>;
      case 'execute': return <><PlayCircle className="h-4 w-4 text-main" /> Transactions Awaiting Execution</>;
      case 'admin_close': return <><Lock className="h-4 w-4 text-main" /> In-Progress Transactions — Admin Closure</>;
    }
  };

  const getEmptyMessage = () => {
    switch (mode) {
      case 'admin': return 'No pending transactions.';
      case 'admin_approve': return 'No transactions awaiting admin approval.';
      case 'execute': return 'No transactions awaiting execution.';
      case 'admin_close': return 'No in-progress transactions to close.';
    }
  };

  if (transactions.length === 0) {
    return (
      <div className="bg-white border border-dashed rounded-lg p-8 text-center">
        <div className="mx-auto w-10 h-10 bg-slate-50 rounded-full flex items-center justify-center mb-3">
          <CheckCircle2 className="h-5 w-5 text-slate-300" />
        </div>
        <h3 className="text-slate-700 font-medium text-sm">Queue Empty</h3>
        <p className="text-slate-400 text-xs mt-1">{getEmptyMessage()}</p>
      </div>
    );
  }

  const dialogTitle =
    actionType === 'admin_approve' ? 'Approve Transaction'
    : actionType === 'admin_reject' ? 'Reject Transaction'
    : actionType === 'execute' ? 'Mark Transaction as Executed'
    : 'Close Transaction';

  const dialogDesc =
    actionType === 'admin_approve'
      ? `You are approving the ${selectedTx?.type} of ${selectedTx?.asset_name}.`
    : actionType === 'admin_reject'
      ? `Provide a reason for rejecting the ${selectedTx?.type} of ${selectedTx?.asset_name}. The initiator will be notified.`
    : actionType === 'execute'
      ? `Confirm that you have physically executed the ${selectedTx?.type} of ${selectedTx?.asset_name}.`
    : `Close this ${selectedTx?.type} transaction for ${selectedTx?.asset_name} and finalise the asset record.`;

  const showStageColumn = mode === 'admin';

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-slate-900 flex items-center gap-2 text-sm">
          {getHeaderLabel()}
        </h3>
        <span className="px-2.5 py-0.5 rounded-full bg-main/10 text-main text-xs font-bold whitespace-nowrap">
          {transactions.length} pending
        </span>
      </div>

      {/* Mobile card list */}
      <div className="md:hidden divide-y divide-slate-100">
        {transactions.map((tx) => (
          <div key={tx.id} className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 text-sm truncate">{tx.asset_name}</p>
                <p className="text-xs font-mono text-slate-400 mt-0.5">{tx.asset_number}</p>
              </div>
              <span className={`shrink-0 inline-flex px-2 py-0.5 rounded-md text-xs font-medium ${getTypeStyles(tx.type)}`}>
                {tx.type}
              </span>
            </div>

            <div className="text-sm text-slate-600">
              {tx.type === 'transfer' ? (
                <div className="flex items-center gap-2">
                  <span className="truncate">{tx.from_dept_name}</span>
                  <ArrowRight className="h-3 w-3 text-slate-300 shrink-0" />
                  <span className="font-medium text-slate-900 truncate">{tx.to_dept_name}</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-red-600">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>Permanent {tx.type.charAt(0).toUpperCase() + tx.type.slice(1)}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 text-xs text-slate-500">
                <User className="h-3 w-3 shrink-0" />
                <span>{tx.initiated_by_name}</span>
                <span className="text-slate-300">·</span>
                <span>{format(new Date(tx.initiated_at), 'MMM d')}</span>
              </div>
              {showStageColumn && (
                tx.status === 'in_progress' ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-600">
                    <Lock className="h-2.5 w-2.5" /> Awaiting Closure
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-600">
                    <ShieldCheck className="h-2.5 w-2.5" /> Awaiting Approval
                  </span>
                )
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {(mode === 'admin_approve' || (mode === 'admin' && tx.status !== 'in_progress')) ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 h-8 text-xs border-slate-200"
                    onClick={() => { setSelectedTx(tx); setActionType('admin_approve'); }}
                  >
                    <ShieldCheck className="h-3.5 w-3.5 mr-1 text-indigo-600" />
                    Approve
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 h-8 text-xs border-slate-200 hover:bg-red-50 hover:text-red-600 hover:border-red-200"
                    onClick={() => { setSelectedTx(tx); setActionType('admin_reject'); }}
                  >
                    <XCircle className="h-3.5 w-3.5 mr-1 text-red-500" />
                    Reject
                  </Button>
                </>
              ) : mode === 'execute' ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full h-8 text-xs border-slate-200"
                  onClick={() => { setSelectedTx(tx); setActionType('execute'); }}
                >
                  <PlayCircle className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                  Mark Executed
                </Button>
              ) : (mode === 'admin_close' || (mode === 'admin' && tx.status === 'in_progress')) ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full h-8 text-xs border-slate-200"
                  onClick={() => { setSelectedTx(tx); setActionType('admin_close'); }}
                >
                  <Lock className="h-3.5 w-3.5 mr-1 text-indigo-600" />
                  Close Transaction
                </Button>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {/* Desktop table */}
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent bg-slate-50/30">
              <TableHead>Asset</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Movement</TableHead>
              <TableHead>Initiated</TableHead>
              {showStageColumn && <TableHead>Stage</TableHead>}
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {transactions.map((tx) => (
              <TableRow key={tx.id}>
                <TableCell>
                  <div className="font-medium text-slate-900 whitespace-nowrap">{tx.asset_name}</div>
                  <div className="text-xs font-mono text-slate-400 mt-0.5">{tx.asset_number}</div>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-medium ${getTypeStyles(tx.type)}`}>
                    {tx.type}
                  </span>
                </TableCell>
                <TableCell>
                  {tx.type === 'transfer' ? (
                    <div className="flex items-center gap-2 text-sm text-slate-600">
                      <div className="flex flex-col">
                        <span className="text-[10px] text-slate-400 font-semibold leading-none mb-1">Current</span>
                        <span className="truncate max-w-[120px]">{tx.from_dept_name}</span>
                      </div>
                      <ArrowRight className="h-3 w-3 text-slate-300 mx-1 shrink-0" />
                      <div className="flex flex-col">
                        <span className="text-[10px] text-main font-semibold leading-none mb-1">Target</span>
                        <span className="font-medium text-slate-900 truncate max-w-[120px]">{tx.to_dept_name}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-sm text-red-600">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>Permanent {tx.type.charAt(0).toUpperCase() + tx.type.slice(1)}</span>
                    </div>
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <div className="flex flex-col">
                    <div className="flex items-center gap-1 text-xs text-slate-700 font-medium">
                      <User className="h-3 w-3" /> {tx.initiated_by_name}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {format(new Date(tx.initiated_at), 'MMM d, p')}
                    </div>
                  </div>
                </TableCell>
                {showStageColumn && (
                  <TableCell className="whitespace-nowrap">
                    {tx.status === 'in_progress' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-600">
                        <Lock className="h-2.5 w-2.5" /> Awaiting Closure
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-600">
                        <ShieldCheck className="h-2.5 w-2.5" /> Awaiting Approval
                      </span>
                    )}
                  </TableCell>
                )}
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    {(mode === 'admin_approve' || (mode === 'admin' && tx.status !== 'in_progress')) ? (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs border-slate-200 hover:bg-slate-50"
                          onClick={() => { setSelectedTx(tx); setActionType('admin_approve'); }}
                        >
                          <ShieldCheck className="h-3.5 w-3.5 mr-1.5 text-indigo-600" />
                          Approve
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs border-slate-200 hover:bg-red-50 hover:text-red-600 hover:border-red-200"
                          onClick={() => { setSelectedTx(tx); setActionType('admin_reject'); }}
                        >
                          <XCircle className="h-3.5 w-3.5 mr-1.5 text-red-500" />
                          Reject
                        </Button>
                      </>
                    ) : mode === 'execute' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs border-slate-200 hover:bg-slate-50"
                        onClick={() => { setSelectedTx(tx); setActionType('execute'); }}
                      >
                        <PlayCircle className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />
                        Mark Executed
                      </Button>
                    ) : (mode === 'admin_close' || (mode === 'admin' && tx.status === 'in_progress')) ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs border-slate-200 hover:bg-slate-50"
                        onClick={() => { setSelectedTx(tx); setActionType('admin_close'); }}
                      >
                        <Lock className="h-3.5 w-3.5 mr-1.5 text-indigo-600" />
                        Close Transaction
                      </Button>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ActionWithReasonDialog
        open={!!selectedTx && !!actionType}
        onOpenChange={(open) => { if (!open) { setSelectedTx(null); setActionType(null); } }}
        title={dialogTitle}
        description={dialogDesc}
        submitLabel={
          actionType === 'admin_approve' ? 'Confirm Approval'
          : actionType === 'admin_reject' ? 'Reject Transaction'
          : actionType === 'execute' ? 'Mark as Executed'
          : 'Close & Finalise'
        }
        variant={actionType === 'admin_reject' ? 'destructive' : 'default'}
        requireReason={actionType === 'admin_reject'}
        onSubmit={handleAction}
        icon={
          actionType === 'admin_reject'
            ? <XCircle className="h-5 w-5 text-red-500" />
            : actionType === 'execute'
            ? <PlayCircle className="h-5 w-5 text-emerald-500" />
            : actionType === 'admin_close'
            ? <Lock className="h-5 w-5 text-indigo-500" />
            : <ShieldCheck className="h-5 w-5 text-indigo-500" />
        }
      >
        <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 mb-4 space-y-2">
          <div className="flex justify-between text-xs">
            <span className="text-slate-500 font-medium">Initiator Reason:</span>
            <span className="text-slate-400 italic font-mono">{selectedTx?.asset_number}</span>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed italic border-l-2 border-slate-200 pl-3">
            &quot;{selectedTx?.reason}&quot;
          </p>
        </div>
      </ActionWithReasonDialog>
    </div>
  );
};
