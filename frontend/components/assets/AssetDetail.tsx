'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Asset, 
  AssetDocument, 
  AssetConditionHistory, 
  AssetTransaction, 
  AssetCondition, 
  AssetVerificationStatus, 
  AssetLifecycleStatus,
  AssetActivity 
} from '@/lib/types';
import { assetApi, fileApi } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/Dialog';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

import { FileDisplayRow } from '@/components/ui/SecureFileButton';
import { AssetForm } from './AssetForm';
import { ConditionHistoryTab } from './ConditionHistoryTab';
import { AssetTimeline } from './AssetTimeline';
import { TransactionRequestForm } from './TransactionRequestForm';
import {
  ArrowLeft, Loader2, Building2, User, CheckCircle2,
  Upload, Paperclip, Pencil, ArrowRightLeft,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

type Tab = 'overview' | 'documents' | 'condition_history' | 'timeline';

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

const statusColors: Record<AssetLifecycleStatus, { bg: string; text: string }> = {
  active: { bg: 'bg-emerald-100', text: 'text-emerald-800' },
  disposed: { bg: 'bg-slate-100', text: 'text-slate-800' },
  retired: { bg: 'bg-red-100', text: 'text-red-800' },
  maintenance: { bg: 'bg-amber-100', text: 'text-amber-800' },
};

const verificationLabels: Record<AssetVerificationStatus, string> = {
  pending: 'Pending',
  dept_verified: 'Dept Verified',
  verified: 'Verified',
};

interface AssetDetailProps {
  assetId: string;
  isAdmin?: boolean;
  backUrl: string;
}

export function AssetDetail({ assetId, isAdmin, backUrl }: AssetDetailProps) {
  const router = useRouter();
  const { user, isDeptHead, isAssetOfficer } = useAuth();

  const [asset, setAsset] = useState<Asset | null>(null);
  const [documents, setDocuments] = useState<AssetDocument[]>([]);
  const [conditionHistory, setConditionHistory] = useState<AssetConditionHistory[]>([]);
  const [transactions, setTransactions] = useState<AssetTransaction[]>([]);
  const [activity, setActivity] = useState<AssetActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>('overview');

  const [showEditForm, setShowEditForm] = useState(false);
  const [showTransactionForm, setShowTransactionForm] = useState(false);

  const [deleteDocId, setDeleteDocId] = useState<string | null>(null);
  const [deletingDoc, setDeletingDoc] = useState(false);

  const [actionLoading, setActionLoading] = useState('');
  const [actionError, setActionError] = useState('');

  const fetchAsset = useCallback(async () => {
    try {
      const data = await assetApi.getById(assetId);
      setAsset(data.asset);
      setDocuments(data.documents);
      setConditionHistory(data.conditionHistory);
      setTransactions(data.transactions || []);
      setActivity(data.activity || []);
    } catch (err) {
      console.error('Failed to fetch asset:', err);
    } finally {
      setLoading(false);
    }
  }, [assetId]);

  useEffect(() => {
    fetchAsset();
  }, [assetId, fetchAsset]);

  const handleDeptVerify = async () => {
    if (!asset) return;
    setActionLoading('dept_verify');
    setActionError('');
    try {
      await assetApi.deptVerify(asset.id);
      await fetchAsset();
    } catch (err: unknown) {
      let message = 'Failed to verify';
      if (err && typeof err === 'object' && 'response' in err) {
        const response = (err as { response: { data?: { error?: string } } }).response;
        message = response.data?.error || message;
      } else if (err instanceof Error) {
        message = err.message;
      }
      setActionError(message);
    } finally {
      setActionLoading('');
    }
  };

  const handleAdminVerify = async () => {
    if (!asset) return;
    setActionLoading('admin_verify');
    setActionError('');
    try {
      await assetApi.adminVerify(asset.id);
      await fetchAsset();
    } catch (err: unknown) {
      let message = 'Failed to verify';
      if (err && typeof err === 'object' && 'response' in err) {
        const response = (err as { response: { data?: { error?: string } } }).response;
        message = response.data?.error || message;
      } else if (err instanceof Error) {
        message = err.message;
      }
      setActionError(message);
    } finally {
      setActionLoading('');
    }
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !asset) return;
    try {
      await assetApi.uploadDocument(asset.id, file, 'other', 'Asset document');
      await fetchAsset();
    } catch (err) {
      console.error('Upload failed:', err);
    }
  };

  const handleDeleteDocument = async () => {
    if (!deleteDocId || !asset) return;
    setDeletingDoc(true);
    try {
      await assetApi.deleteDocument(asset.id, deleteDocId);
      setDeleteDocId(null);
      await fetchAsset();
    } catch (err) {
      console.error('Delete document failed:', err);
    } finally {
      setDeletingDoc(false);
    }
  };

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!asset) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">Asset not found</p>
        <Button variant="outline" className="mt-4" onClick={() => router.push(backUrl)}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Go Back
        </Button>
      </div>
    );
  }

  const canEdit = isAssetOfficer;
  const canUploadDocs = isDeptHead || isAssetOfficer;

  const tabs: { id: Tab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'documents', label: 'Documents' },
    { id: 'condition_history', label: 'Conditions' },
    { id: 'timeline', label: 'Timeline' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <button
            onClick={() => router.push(backUrl)}
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Assets
          </button>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-bold sm:text-2xl">{asset.name}</h1>
            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${conditionColors[asset.condition].bg} ${conditionColors[asset.condition].text}`}>
              {asset.condition}
            </span>
            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[asset.status].bg} ${statusColors[asset.status].text}`}>
              {asset.status}
            </span>
            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${verificationColors[asset.verification_status].bg} ${verificationColors[asset.verification_status].text}`}>
              {verificationLabels[asset.verification_status]}
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-1 font-mono">{asset.asset_number}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isDeptHead && asset.verification_status === 'pending' && (
            <Button
              size="sm"
              onClick={handleDeptVerify}
              disabled={actionLoading === 'dept_verify'}
            >
              {actionLoading === 'dept_verify' && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
              Confirm Custody
            </Button>
          )}

          {(isAdmin || isAssetOfficer) && asset.verification_status === 'dept_verified' && (
            <Button
              size="sm"
              onClick={handleAdminVerify}
              disabled={actionLoading === 'admin_verify'}
            >
              {actionLoading === 'admin_verify' && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
              <CheckCircle2 className="h-4 w-4 mr-1" />
              Final Verify
            </Button>
          )}

          {isAssetOfficer && asset.status === 'active' && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowTransactionForm(true)}
              disabled={transactions.some(t => !['completed', 'rejected'].includes(t.status))}
            >
              <ArrowRightLeft className="h-4 w-4 mr-1" />
              {transactions.some(t => !['completed', 'rejected'].includes(t.status))
                ? 'Transaction In Progress'
                : 'Initiate Transaction'}
            </Button>
          )}

          {canEdit && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowEditForm(true)}
            >
              <Pencil className="h-4 w-4 mr-1" />
              Edit
            </Button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
          {actionError}
        </div>
      )}

      {/* Tab Navigation + Content */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as Tab)}>
        <TabsList variant="line" className="w-full justify-start overflow-x-auto">
          {tabs.map(tab => (
            <TabsTrigger key={tab.id} value={tab.id} className="shrink-0 flex-none">
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="min-h-[300px] pt-6">
          <TabsContent value="overview">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Asset Details */}
              <div className="border rounded-lg p-5 space-y-4 shadow-sm bg-white">
                <h3 className="font-medium text-lg border-b pb-2">Technical Specifications</h3>
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-sm">
                    <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="text-muted-foreground">Responsible Dept:</span>
                    <span className="font-medium">{asset.department_name || 'Unassigned'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-muted-foreground">Category:</span>
                    <span className="font-medium">{asset.category}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-muted-foreground">Current State:</span>
                    <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-full ${statusColors[asset.status].bg} ${statusColors[asset.status].text}`}>
                      {asset.status}
                    </span>
                  </div>
                  {asset.dept_verified_by_name && (
                    <div className="text-sm">
                      <span className="text-muted-foreground">Custodian Confirmed:</span>{' '}
                      <span className="font-medium">{asset.dept_verified_by_name}</span>
                    </div>
                  )}
                  {asset.created_by_name && (
                    <div className="flex items-center gap-2 text-sm">
                      <User className="h-4 w-4 text-muted-foreground shrink-0" />
                      <span className="text-muted-foreground">Recorded by:</span>
                      <span className="font-medium">{asset.created_by_name}</span>
                    </div>
                  )}
                  <div className="text-xs text-muted-foreground pt-2 border-t">
                    Last updated {formatDate(asset.updated_at)}
                  </div>
                </div>
              </div>

              {/* Metadata */}
              <div className="border rounded-lg p-5 space-y-4 shadow-sm bg-white">
                <h3 className="font-medium text-lg border-b pb-2">Custom Attributes</h3>
                {asset.metadata && Object.keys(asset.metadata).length > 0 ? (
                  <div className="grid grid-cols-2 gap-4">
                    {Object.entries(asset.metadata).map(([key, value]) => (
                      <div key={key} className="text-sm">
                        <span className="text-muted-foreground block text-xs capitalize mb-0.5">{key.replace(/_/g, ' ')}</span>
                        <span className="font-medium text-slate-900">{String(value)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground py-4 text-center italic">No additional metadata recorded</p>
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="documents">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-lg font-medium">Files & Documentation</h3>
                {canUploadDocs && (
                  <label className="cursor-pointer">
                    <input type="file" className="hidden" onChange={handleDocumentUpload} />
                    <span className="inline-flex items-center gap-2 px-4 py-2 bg-main text-white rounded-md text-sm font-medium hover:bg-main/90 transition-colors">
                      <Upload className="h-4 w-4" />
                      Add Document
                    </span>
                  </label>
                )}
              </div>

              {documents.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-48 text-center border-2 border-dashed rounded-lg bg-slate-50/50">
                  <Paperclip className="h-10 w-10 text-slate-300 mb-2" />
                  <p className="text-slate-500 font-medium">No documents attached</p>
                  <p className="text-xs text-slate-400">Upload title deeds, logbooks, or maintenance logs</p>
                </div>
              ) : (
                <div className="grid gap-3">
                  {documents.map(doc => {
                    const filename = doc.file_path.split('/').pop() || doc.file_name;
                    return (
                      <FileDisplayRow
                        key={doc.id}
                        filename={doc.file_name}
                        type={doc.document_type}
                        uploader={doc.uploaded_by_name}
                        date={formatDate(doc.uploaded_at)}
                        downloadUrl={fileApi.getAssetFileUrl(assetId, filename)}
                        canDelete={!isAdmin && doc.uploaded_by === user?.id}
                        onDelete={() => setDeleteDocId(doc.id)}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="condition_history">
            <ConditionHistoryTab entries={conditionHistory} />
          </TabsContent>

          <TabsContent value="timeline">
            <AssetTimeline
              asset={asset}
              conditionHistory={conditionHistory}
              transactions={transactions}
              activity={activity}
            />
          </TabsContent>
        </div>
      </Tabs>

      {/* Dialogs */}
      <Dialog open={showEditForm} onOpenChange={setShowEditForm}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Asset</DialogTitle>
            <DialogDescription>Update baseline information for this asset</DialogDescription>
          </DialogHeader>
          <AssetForm
            initialData={asset}
            onSuccess={() => { setShowEditForm(false); fetchAsset(); }}
            onCancel={() => setShowEditForm(false)}
          />
        </DialogContent>
      </Dialog>

      {isAssetOfficer && (
        <TransactionRequestForm
          asset={asset}
          isOpen={showTransactionForm}
          onClose={() => setShowTransactionForm(false)}
          onSuccess={() => {
            fetchAsset();
            setActiveTab('timeline');
          }}
        />
      )}

      <ConfirmDialog
        open={!!deleteDocId}
        onOpenChange={(open) => { if (!open) setDeleteDocId(null); }}
        title="Remove Document"
        description="Permanently delete this file from the system? This action cannot be reversed."
        confirmLabel="Delete Forever"
        variant="destructive"
        onConfirm={handleDeleteDocument}
        loading={deletingDoc}
      />

    </div>
  );
}
