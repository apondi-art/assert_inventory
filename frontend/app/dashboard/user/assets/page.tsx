'use client';

import { useState, useEffect, useCallback } from 'react';
import { Asset, AssetCondition, AssetVerificationStatus, AssetTransaction } from '@/lib/types';
import { assetApi } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { AssetTable } from '@/components/assets/AssetTable';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/Dialog';
import { AssetForm } from '@/components/assets/AssetForm';
import { TransactionApprovalTable } from '@/components/assets/TransactionApprovalTable';

import { useAuth } from '@/contexts/AuthContext';
import {
  Package,
  Plus,
  Search,
  Loader2,
  CheckCircle2,
  Clock,
  ArrowRight,
} from 'lucide-react';

export default function UserAssetsPage() {
  const { hasAssetRole, isAssetOfficer, isDeptHead, user } = useAuth();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [pendingTransactions, setPendingTransactions] = useState<AssetTransaction[]>([]);
  const [incomingTransactions, setIncomingTransactions] = useState<AssetTransaction[]>([]);
  const [custodyLoading, setCustodyLoading] = useState('');
  const [acceptTxLoading, setAcceptTxLoading] = useState('');

  const loadIncomingTransactions = useCallback(async () => {
    try {
      const data = await assetApi.getIncomingTransactions();
      setIncomingTransactions(data.transactions);
    } catch {
      // silently fail
    }
  }, []);

  const loadPendingTransactions = useCallback(async () => {
    try {
      const data = await assetApi.getExecutableTransactions();
      setPendingTransactions(data.transactions);
    } catch {
      // silently fail
    }
  }, []);

  useEffect(() => {
    if (isAssetOfficer) {
      loadPendingTransactions();
    }
    if (isDeptHead) {
      loadIncomingTransactions();
    }
  }, [isAssetOfficer, isDeptHead, loadPendingTransactions, loadIncomingTransactions]);

  const handleAcceptTransaction = async (txId: string) => {
    setAcceptTxLoading(txId);
    try {
      await assetApi.acceptTransaction(txId);
      await loadIncomingTransactions();
      await loadAssets();
    } catch (err) {
      console.error('Failed to accept transaction:', err);
    } finally {
      setAcceptTxLoading('');
    }
  };

  const handleConfirmCustody = async (assetId: string) => {
    setCustodyLoading(assetId);
    try {
      await assetApi.deptVerify(assetId);
      await loadAssets();
    } catch (err) {
      console.error('Failed to confirm custody:', err);
    } finally {
      setCustodyLoading('');
    }
  };

  const loadAssets = useCallback(async () => {
    setLoading(true);
    try {
      const filters: {
        condition?: AssetCondition;
        verification_status?: AssetVerificationStatus;
        dept_id?: string;
      } = {};
      const data = await assetApi.list(filters);
      setAssets(data.assets);
    } catch (err) {
      console.error('Failed to load assets:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  const kpis = {
    total: assets.length,
    pending: assets.filter(a => a.verification_status === 'pending').length,
    verified: assets.filter(a => a.verification_status === 'verified').length,
  };

  if (!hasAssetRole) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-slate-500 font-medium">Access Restricted: Insufficient Permissions</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
            {isAssetOfficer ? 'Asset Inventory' : 'Department Inventory'}
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            {isAssetOfficer
              ? 'Central management of municipal assets across all departments'
              : 'View and verify assets assigned to your department'}
          </p>
        </div>
        {isAssetOfficer && (
          <Button onClick={() => setShowForm(true)} className="bg-main hover:bg-main/90 shadow-md w-full sm:w-auto">
            <Plus className="h-4 w-4 mr-2" />
            Register New Asset
          </Button>
        )}
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Total Assets', value: kpis.total, icon: Package, color: 'text-slate-600', bg: 'bg-slate-50' },
          { label: 'Pending Verification', value: kpis.pending, icon: Clock, color: 'text-amber-600', bg: 'bg-amber-50' },
          { label: 'Fully Verified', value: kpis.verified, icon: CheckCircle2, color: 'text-green-600', bg: 'bg-green-50' },
        ].map(kpi => (
          <div key={kpi.label} className={`${kpi.bg} border border-slate-200 rounded-xl p-4 flex items-center gap-3`}>
            <div className={`rounded-lg p-2 shrink-0 ${kpi.bg}`}>
              <kpi.icon className={`h-5 w-5 ${kpi.color}`} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                <p className="text-2xl font-bold text-slate-900">{kpi.value}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Dept Head Action: Custody Confirmation */}
      {isDeptHead && assets.filter(a => a.verification_status === 'pending' && a.dept_id === user?.department_id).length > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 space-y-4 shadow-sm animate-in fade-in zoom-in duration-300">
          <div className="flex items-start gap-3">
            <div className="bg-blue-100 p-2 rounded-lg">
              <Clock className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-blue-900 uppercase tracking-tight">Custody Confirmation Required</h2>
              <p className="text-xs text-blue-600 mt-0.5">
                The following assets have been registered to your department. Verify and accept responsibility.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {assets.filter(a => a.verification_status === 'pending' && a.dept_id === user?.department_id).map(asset => (
              <div key={asset.id} className="bg-white rounded-lg border border-blue-100 p-3 flex items-center justify-between shadow-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 text-sm truncate">{asset.name}</p>
                  <p className="text-[10px] font-mono text-slate-400">{asset.asset_number}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs bg-blue-50 text-blue-700 hover:bg-blue-100 border-blue-100"
                  onClick={() => handleConfirmCustody(asset.id)}
                  disabled={custodyLoading === asset.id}
                >
                  {custodyLoading === asset.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Confirm'}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Dept Head Action: Incoming Transfers */}
      {isDeptHead && incomingTransactions.length > 0 && (
        <div className="bg-purple-50 border border-purple-200 rounded-xl p-5 space-y-4 shadow-sm animate-in slide-in-from-left-4 duration-400">
          <div className="flex items-start gap-3">
            <div className="bg-purple-100 p-2 rounded-lg">
              <ArrowRight className="h-5 w-5 text-purple-600" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-purple-900 uppercase tracking-tight">Incoming Transfers</h2>
              <p className="text-xs text-purple-600 mt-0.5">Accept these assets to complete the inter-departmental transfer.</p>
            </div>
          </div>
          <div className="space-y-2">
            {incomingTransactions.map(tx => (
              <div key={tx.id} className="bg-white rounded-lg border border-purple-100 p-4 shadow-sm flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-bold uppercase bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded shrink-0">{tx.type}</span>
                    <p className="font-semibold text-slate-900 text-sm">{tx.asset_name}</p>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    From <span className="font-medium text-slate-700">{tx.from_dept_name}</span> &middot; Requested by {tx.initiated_by_name}
                  </p>
                  {tx.reason && <p className="text-xs text-slate-400 italic mt-1 bg-slate-50 p-2 rounded">&quot;{tx.reason}&quot;</p>}
                </div>
                <Button
                  size="sm"
                  className="h-9 bg-purple-600 hover:bg-purple-700 shadow-sm w-full sm:w-auto shrink-0"
                  onClick={() => handleAcceptTransaction(tx.id)}
                  disabled={acceptTxLoading === tx.id}
                >
                  {acceptTxLoading === tx.id ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Accept Receipt'}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ASSET_OFFICER: Execute Queue (admin_approved non-transfers) */}
      {isAssetOfficer && (
        <TransactionApprovalTable
          transactions={pendingTransactions}
          onRefresh={loadPendingTransactions}
          mode="execute"
        />
      )}

      {/* Registry Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
        <div className="p-4 border-b border-slate-100 bg-slate-50/30 flex items-center justify-between flex-wrap gap-3">
          <h2 className="font-bold text-slate-900 text-sm uppercase tracking-wider">Asset Registry</h2>
          <div className="relative w-full sm:w-auto min-w-[300px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Filter by name or ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-main/50"
            />
          </div>
        </div>

        <AssetTable
          assets={assets}
          loading={loading}
          userRole={isAssetOfficer ? 'asset_officer' : isDeptHead ? 'dept_head' : 'user'}
          basePath="/dashboard/user/assets"
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          showSearch={false}
          emptyMessage="No assets found in registry"
        />
      </div>

      {/* Register Asset Dialog */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Registry Intake</DialogTitle>
            <DialogDescription>Input primary details for the new physical asset.</DialogDescription>
          </DialogHeader>
          <AssetForm
            onSuccess={() => { setShowForm(false); loadAssets(); }}
            onCancel={() => setShowForm(false)}
          />
        </DialogContent>
      </Dialog>

    </div>
  );
}
