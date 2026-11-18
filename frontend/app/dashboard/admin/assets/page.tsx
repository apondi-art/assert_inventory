'use client';

import { useState, useEffect, useCallback } from 'react';
import { Asset, AssetCondition, AssetVerificationStatus, AssetTransaction, Department } from '@/lib/types';
import { assetApi, departmentApi } from '@/lib/api';
import { reportUtils } from '@/lib/reportUtils';
import { Button } from '@/components/ui/Button';
import { TransactionApprovalTable } from '@/components/assets/TransactionApprovalTable';
import { useAuth } from '@/contexts/AuthContext';
import Link from 'next/link';
import {
  Package,
  Search,
  Loader2,
  CheckCircle2,
  Clock,
  Download,
  AlertTriangle,
  Activity,
  Building2,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';

const conditionColors: Record<AssetCondition, { bg: string; text: string }> = {
  good: { bg: 'bg-green-100', text: 'text-green-800' },
  fair: { bg: 'bg-yellow-100', text: 'text-yellow-800' },
  poor: { bg: 'bg-orange-100', text: 'text-orange-800' },
  condemned: { bg: 'bg-red-100', text: 'text-red-800' },
};

const verificationColors: Record<AssetVerificationStatus, { bg: string; text: string }> = {
  pending: { bg: 'bg-gray-100', text: 'text-gray-800' },
  dept_verified: { bg: 'bg-blue-100', text: 'text-blue-800' },
  verified: { bg: 'bg-green-100', text: 'text-green-800' },
};

const verificationLabels: Record<AssetVerificationStatus, string> = {
  pending: 'Pending',
  dept_verified: 'Dept Verified',
  verified: 'Verified',
};

export default function AdminAssetsPage() {
  const { isAdmin } = useAuth();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [deptVerifiedAssets, setDeptVerifiedAssets] = useState<Asset[]>([]);
  const [queuedTransactions, setQueuedTransactions] = useState<AssetTransaction[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCondition, setFilterCondition] = useState<AssetCondition | ''>('');
  const [filterVerification, setFilterVerification] = useState<AssetVerificationStatus | ''>('');
  const [filterDept, setFilterDept] = useState('');
  const loadAssets = useCallback(async () => {
    setLoading(true);
    try {
      const filters: {
        condition?: AssetCondition;
        verification_status?: AssetVerificationStatus;
        dept_id?: string;
      } = {};
      if (filterCondition) filters.condition = filterCondition;
      if (filterVerification) filters.verification_status = filterVerification;
      if (filterDept) filters.dept_id = filterDept;
      const data = await assetApi.list(filters);
      setAssets(data.assets);
    } catch (err) {
      console.error('Failed to load assets:', err);
    } finally {
      setLoading(false);
    }
  }, [filterCondition, filterVerification, filterDept]);

  const loadExtraData = useCallback(async () => {
    try {
      const [depts, initiated, inProgress, deptVerified] = await Promise.all([
        departmentApi.list(),
        assetApi.getPendingTransactions(),
        assetApi.getInProgressTransactions(),
        assetApi.list({ verification_status: 'dept_verified' }),
      ]);
      setDepartments(depts.departments);
      setQueuedTransactions([...initiated.transactions, ...inProgress.transactions]);
      setDeptVerifiedAssets(deptVerified.assets);
    } catch (err) {
      console.error('Failed to load data:', err);
    }
  }, []);

  const handleRefresh = useCallback(async () => {
    await Promise.all([loadExtraData(), loadAssets()]);
  }, [loadExtraData, loadAssets]);

  useEffect(() => {
    loadExtraData();
  }, [loadExtraData]);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  const filteredAssets = assets.filter(a => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      a.name.toLowerCase().includes(term) ||
      a.asset_number.toLowerCase().includes(term) ||
      (a.department_name || '').toLowerCase().includes(term)
    );
  });

  // KPIs
  const kpis = {
    total: assets.length,
    pending: assets.filter(a => a.verification_status === 'pending').length,
    verified: assets.filter(a => a.verification_status === 'verified').length,
    disposed: assets.filter(a => a.status === 'disposed').length,
    critical: assets.filter(a => (a.condition === 'poor' || a.condition === 'condemned') && a.status === 'active').length,
  };

  if (!isAdmin) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-slate-500 font-medium">Restricted Access: Administrators Only</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex items-start gap-2">
            <Package className="h-6 w-6 text-main mt-0.5 shrink-0" />
            <h1 className="text-2xl font-bold text-slate-900">Assets & Inventory</h1>
          </div>
          <p className="text-slate-500 text-sm mt-1">Registry of all municipal physical assets and their movement lifecycle</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => reportUtils.previewAssets()}>
            <Download className="h-4 w-4 mr-2" />
            Preview PDF
          </Button>
          <Button variant="outline" onClick={() => reportUtils.downloadAssets('excel')}>
            <Download className="h-4 w-4 mr-2" />
            Excel
          </Button>
          <Button variant="outline" onClick={() => reportUtils.downloadAssets('csv')}>
            <Download className="h-4 w-4 mr-2" />
            CSV
          </Button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Registry', value: kpis.total, icon: Package, color: 'text-slate-600', bg: 'bg-slate-50' },
          { label: 'Unverified', value: kpis.pending, icon: Clock, color: 'text-amber-600', bg: 'bg-amber-50' },
          { label: 'Fully Verified', value: kpis.verified, icon: CheckCircle2, color: 'text-green-600', bg: 'bg-green-50' },
          { label: 'Disposed Assets', value: kpis.disposed, icon: Activity, color: 'text-slate-400', bg: 'bg-slate-50' },
          { label: 'Needs Attention', value: kpis.critical, icon: AlertTriangle, color: 'text-red-600', bg: 'bg-red-50' },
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

      {/* Assets Awaiting Admin Verification */}
      {deptVerifiedAssets.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between gap-2">
            <h3 className="font-semibold text-slate-900 flex items-center gap-2 text-sm">
              <ShieldCheck className="h-4 w-4 text-main" /> Assets Awaiting Final Verification
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-main/10 text-main text-xs font-bold">
              {deptVerifiedAssets.length} pending
            </span>
          </div>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent bg-slate-50/30">
                <TableHead>Asset</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Department</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {deptVerifiedAssets.map(asset => (
                <TableRow key={asset.id}>
                  <TableCell>
                    <div className="font-medium text-slate-900">{asset.name}</div>
                    <div className="text-xs font-mono text-slate-400 mt-0.5">{asset.asset_number}</div>
                  </TableCell>
                  <TableCell className="text-sm text-slate-600">{asset.category}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2 text-sm text-slate-700">
                      <Building2 className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                      {asset.department_name || '-'}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <Link
                      href={`/dashboard/admin/assets/${asset.id}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-main bg-main/5 rounded-lg hover:bg-main hover:text-white transition-all"
                    >
                      Verify
                      <ChevronRight className="h-3 w-3" />
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Admin Transaction Queue */}
      <TransactionApprovalTable
        transactions={queuedTransactions}
        onRefresh={handleRefresh}
        mode="admin"
      />

      {/* Main Inventory Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Physical Asset Registry</h2>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="relative flex-1 min-w-0 w-full sm:min-w-[250px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by asset name, ID, or department..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-main/50 transition-all"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={filterCondition}
              onChange={(e) => setFilterCondition(e.target.value as AssetCondition | '')}
              className="text-sm px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-main/50"
            >
              <option value="">All Conditions</option>
              <option value="good">Good</option>
              <option value="fair">Fair</option>
              <option value="poor">Poor</option>
              <option value="condemned">Condemned</option>
            </select>

            <select
              value={filterVerification}
              onChange={(e) => setFilterVerification(e.target.value as AssetVerificationStatus | '')}
              className="text-sm px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-main/50"
            >
              <option value="">All Verification</option>
              <option value="pending">Pending</option>
              <option value="dept_verified">Dept Verified</option>
              <option value="verified">Verified</option>
            </select>

            <select
              value={filterDept}
              onChange={(e) => setFilterDept(e.target.value)}
              className="text-sm px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-main/50"
            >
              <option value="">All Departments</option>
              {departments.map(d => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Asset Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-64 gap-3">
              <Loader2 className="h-8 w-8 animate-spin text-main" />
              <p className="text-xs text-slate-500 font-medium">Syncing Registry...</p>
            </div>
          ) : filteredAssets.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-slate-500 p-8">
              <Package className="h-12 w-12 mb-4 text-slate-200" />
              <p className="font-medium text-slate-400">No matching assets found</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent bg-slate-50/50">
                  <TableHead>Asset</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead className="text-center">Condition</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  <TableHead className="text-right">Verification</TableHead>
                  <TableHead className="text-right"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAssets.map(asset => (
                  <TableRow key={asset.id}>
                    <TableCell className="whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{asset.name}</div>
                      <div className="text-xs font-mono text-slate-400 mt-0.5">{asset.asset_number}</div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="text-sm text-slate-600">{asset.category}</div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="flex items-center gap-2 text-sm text-slate-700">
                        <Building2 className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                        <span className="truncate max-w-[150px]">{asset.department_name || '-'}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-center whitespace-nowrap">
                      <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-md border ${conditionColors[asset.condition].bg} ${conditionColors[asset.condition].text} border-current/10`}>
                        {asset.condition}
                      </span>
                    </TableCell>
                    <TableCell className="text-center whitespace-nowrap">
                      <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-md ${asset.status === 'active' ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-600'}`}>
                        {asset.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${verificationColors[asset.verification_status].text}`}>
                        <div className={`w-1.5 h-1.5 rounded-full ${verificationColors[asset.verification_status].bg.replace('bg-', 'bg-current opacity-')} `} />
                        {verificationLabels[asset.verification_status]}
                      </span>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                        <Link
                          href={`/dashboard/admin/assets/${asset.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-main bg-main/5 rounded-lg hover:bg-main hover:text-white transition-all"
                        >
                          Manage
                          <ChevronRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

    </div>
  );
}
