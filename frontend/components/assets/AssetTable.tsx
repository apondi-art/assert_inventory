'use client';

import { Asset } from '@/lib/types';
import { conditionColors, verificationColors, lifecycleColors } from '@/lib/constants/assets';
import { Building2, ChevronRight, Loader2, Search } from 'lucide-react';
import Link from 'next/link';

interface AssetTableProps {
  assets: Asset[];
  loading?: boolean;
  userRole?: 'admin' | 'dept_head' | 'asset_officer' | 'user';
  basePath?: string;
  searchTerm?: string;
  onSearchChange?: (term: string) => void;
  emptyMessage?: string;
  showSearch?: boolean;
}

export function AssetTable({
  assets,
  loading = false,
  userRole = 'user',
  basePath = '/dashboard/user/assets',
  searchTerm = '',
  onSearchChange,
  emptyMessage = 'No assets found',
  showSearch = true,
}: AssetTableProps) {
  const filteredAssets = searchTerm
    ? assets.filter(
        (a) =>
          a.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          a.asset_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
          a.category?.toLowerCase().includes(searchTerm.toLowerCase())
      )
    : assets;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-main" />
      </div>
    );
  }

  if (filteredAssets.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-slate-400">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div>
      {showSearch && onSearchChange && (
        <div className="px-6 py-4 border-b border-slate-100">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search assets..."
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-main/20"
            />
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/50 border-b border-slate-100 text-xs font-medium text-slate-500">
              <th className="px-4 py-3 whitespace-nowrap">Asset</th>
              <th className="px-4 py-3 whitespace-nowrap">Category</th>
              <th className="px-4 py-3 whitespace-nowrap">Department</th>
              <th className="px-4 py-3 text-center whitespace-nowrap">Condition</th>
              <th className="px-4 py-3 text-center whitespace-nowrap">Status</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">Verification</th>
              <th className="px-4 py-3 text-right"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredAssets.map((asset) => (
              <tr key={asset.id} className="hover:bg-slate-50/50 transition-colors group">
                <td className="px-4 py-3 whitespace-nowrap">
                  <div className="font-semibold text-slate-900">{asset.name}</div>
                  <div className="text-xs font-mono text-slate-400 mt-0.5">{asset.asset_number}</div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <div className="text-sm text-slate-600">{asset.category}</div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <div className="flex items-center gap-2 text-sm text-slate-700">
                    <Building2 className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                    <span className="truncate max-w-[150px]">{asset.department_name || '-'}</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-center whitespace-nowrap">
                  <span
                    className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-md border ${
                      conditionColors[asset.condition].bg
                    } ${conditionColors[asset.condition].text} border-current/10`}
                  >
                    {asset.condition}
                  </span>
                </td>
                <td className="px-4 py-3 text-center whitespace-nowrap">
                  <span
                    className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-md ${
                      lifecycleColors[asset.status]?.bg || 'bg-slate-100'
                    } ${lifecycleColors[asset.status]?.text || 'text-slate-600'}`}
                  >
                    {asset.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                      verificationColors[asset.verification_status].text
                    }`}
                  >
                    <div
                      className={`w-1.5 h-1.5 rounded-full ${
                        verificationColors[asset.verification_status].bg
                      }`}
                    />
                    {verificationColors[asset.verification_status].label}
                  </span>
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <Link
                    href={`${basePath}/${asset.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-main bg-main/5 rounded-lg hover:bg-main hover:text-white transition-all opacity-100 md:opacity-0 md:group-hover:opacity-100"
                  >
                    {userRole === 'admin' ? 'Manage' : 'View'}
                    <ChevronRight className="h-3 w-3" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
