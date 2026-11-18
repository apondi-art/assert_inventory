'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Project, ProjectDocument, ProjectStatus, Department, Requisition } from '@/lib/types';
import { projectApi, departmentApi, milestoneApi, paymentApi, noteApi, requisitionApi, fileApi } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/Dialog';
import { ReportsTab } from './ReportsTab';
import { NotesTab } from './NotesTab';
import { PaymentsTab } from './PaymentsTab';
import { MilestonesTab } from './MilestonesTab';
import { ActivityTab } from './ActivityTab';
import { CompletionDialog } from './CompletionDialog';
import { ProjectForm } from './ProjectForm';
import { RequisitionView } from '../requisitions/RequisitionView';
import {
  ArrowLeft, Loader2, Calendar, Banknote, User, Building2,
  Upload, Paperclip, CheckCircle2,
  AlertTriangle, Target, Pencil, Download, AlertCircle, Info, X, Check
} from 'lucide-react';
import { exportProjectOverviewPdf } from './exportProjectPdf';
import { useAuth } from '@/contexts/AuthContext';
import { FileDisplayRow } from '@/components/ui/SecureFileButton';

const statusColors: Record<ProjectStatus, { bg: string; text: string }> = {
  planned: { bg: 'bg-gray-100', text: 'text-gray-800' },
  in_progress: { bg: 'bg-blue-100', text: 'text-blue-800' },
  delayed: { bg: 'bg-yellow-100', text: 'text-yellow-800' },
  completed: { bg: 'bg-green-100', text: 'text-green-800' },
  cancelled: { bg: 'bg-red-100', text: 'text-red-800' },
};

const statusLabels: Record<ProjectStatus, string> = {
  planned: 'Planned',
  in_progress: 'In Progress',
  delayed: 'Delayed',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const VALID_STATUS_TRANSITIONS: Record<ProjectStatus, ProjectStatus[]> = {
  planned: ['in_progress', 'cancelled'],
  in_progress: ['delayed', 'completed', 'cancelled'],
  delayed: ['in_progress', 'completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

type Tab = 'overview' | 'milestones' | 'reports' | 'notes' | 'payments' | 'documents' | 'activity' | 'admin';

interface ProjectDetailProps {
  projectId: string;
  isAdmin?: boolean;
  backUrl: string;
}

export function ProjectDetail({ projectId, isAdmin, backUrl }: ProjectDetailProps) {
  const router = useRouter();
  const { user } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [documents, setDocuments] = useState<ProjectDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [showCompletion, setShowCompletion] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [requisition, setRequisition] = useState<Requisition | null>(null);
  const [showRequisition, setShowRequisition] = useState(false);
  const [loadingReq, setLoadingRequisition] = useState(false);
  const [showRejectCompletionDialog, setShowRejectCompletionDialog] = useState(false);
  const [rejectCompletionReason, setRejectCompletionReason] = useState('');
  const [processingCompletion, setProcessingCompletion] = useState(false);

  const fetchProject = async () => {
    try {
      const data = await projectApi.getById(projectId);
      setProject(data.project);
      setDocuments(data.documents);
    } catch (err) {
      console.error('Failed to fetch project:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProject();
    departmentApi.list().then(d => setDepartments(d.departments)).catch(() => {});
  }, [projectId]);

  const handleStatusChange = (newStatus: ProjectStatus) => {
    if (newStatus === 'completed') {
      setShowCompletion(true);
    }
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await projectApi.uploadDocument(projectId, file, 'other', 'Project document');
      fetchProject();
    } catch (err: any) {
      console.error('Failed to upload document:', err);
    }
  };

  const handleApproveCompletion = async () => {
    if (!project) return;
    setProcessingCompletion(true);
    try {
      await projectApi.approveCompletion(project.id);
      fetchProject();
    } catch (err: any) {
      console.error('Failed to approve completion:', err);
    } finally {
      setProcessingCompletion(false);
    }
  };

  const handleRejectCompletion = async () => {
    if (!project || !rejectCompletionReason.trim()) return;
    setProcessingCompletion(true);
    try {
      await projectApi.rejectCompletion(project.id, rejectCompletionReason);
      setShowRejectCompletionDialog(false);
      setRejectCompletionReason('');
      fetchProject();
    } catch (err: any) {
      console.error('Failed to reject completion:', err);
    } finally {
      setProcessingCompletion(false);
    }
  };



  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const formatCurrency = (amount: number | null) => {
    if (amount === null) return '-';
    return 'Ksh ' + new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
  };

  const handleDownloadOverview = async () => {
    if (!project) return;
    setDownloading(true);
    try {
      const [{ milestones }, { payments }, { notes }] = await Promise.all([
        milestoneApi.getByProjectId(projectId),
        paymentApi.getByProjectId(projectId),
        noteApi.getByProjectId(projectId),
      ]);
      await exportProjectOverviewPdf(project, milestones, payments, notes);
    } catch (err) {
      console.error('Failed to generate overview PDF:', err);
    } finally {
      setDownloading(false);
    }
  };

  const handleViewRequisition = async () => {
    if (!project?.requisition_id) return;
    setLoadingRequisition(true);
    try {
      const data = await requisitionApi.getById(project.requisition_id);
      setRequisition(data);
      setShowRequisition(true);
    } catch (err) {
      console.error('Failed to fetch requisition:', err);
    } finally {
      setLoadingRequisition(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">Project not found</p>
        <Button variant="outline" className="mt-4" onClick={() => router.push(backUrl)}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Go Back
        </Button>
      </div>
    );
  }

  const allowedTransitions = VALID_STATUS_TRANSITIONS[project.status].filter(s => {
    if (s === 'in_progress') return false;
    if (s === 'cancelled') return false;
    return true;
  });
  const isProjectManager = project?.project_manager_id === user?.id;

  const tabs: { id: Tab; label: string; icon?: any }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'milestones', label: 'Milestones' },
    { id: 'reports', label: 'Reports' },
    { id: 'notes', label: 'Notes & Issues' },
    { id: 'payments', label: 'Payments' },
    { id: 'documents', label: 'Documents' },
    { id: 'activity', label: 'Activity Log' },
  ];

  if (isAdmin) {
    tabs.push({ id: 'admin', label: 'Admin' });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-3">
        <button
          onClick={() => router.push(backUrl)}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Projects
        </button>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 leading-tight">{project.title}</h1>
              <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[project.status].bg} ${statusColors[project.status].text}`}>
                {statusLabels[project.status]}
              </span>
            </div>
            <p className="text-sm text-muted-foreground mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-mono">{project.project_number}</span>
              {project.requisition_number && (
                <>
                  <span className="text-slate-300">|</span>
                  <span>
                    Req:{' '}
                    <button
                      onClick={handleViewRequisition}
                      className="text-main hover:underline font-mono"
                      disabled={loadingReq}
                    >
                      {project.requisition_number}
                      {loadingReq && <Loader2 className="h-3 w-3 animate-spin inline ml-1" />}
                    </button>
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant="outline"
              onClick={handleDownloadOverview}
              disabled={downloading}
            >
              {downloading
                ? <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                : <Download className="h-4 w-4 mr-1" />}
              Overview PDF
            </Button>
            {!['completed', 'cancelled'].includes(project.status) && isProjectManager && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowEditForm(true)}
              >
                <Pencil className="h-4 w-4 mr-1" />
                Edit
              </Button>
            )}
            {isProjectManager && allowedTransitions.map(status => {
              const isCompletionRequested = !!project.completion_requested_by;
              const actionLabel =
                status === 'delayed' ? 'Mark Delayed' :
                status === 'completed' ? (isCompletionRequested ? 'Completion Pending' : 'Request Completion') :
                statusLabels[status];
              const variant =
                status === 'completed' ? 'default' :
                'outline';
              const isDisabled =
                (status === 'completed' && isCompletionRequested);

              return (
                <Button
                  key={status}
                  size="sm"
                  variant={variant}
                  onClick={() => handleStatusChange(status)}
                  disabled={isDisabled}
                >
                  {status === 'completed' && <CheckCircle2 className="h-4 w-4 mr-1" />}
                  {actionLabel}
                </Button>
              );
            })}
          </div>
        </div>
      </div>

      {!isAdmin && !isProjectManager && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-slate-50 text-slate-600 text-sm border border-slate-200">
          <Info className="h-4 w-4" />
          You are viewing this project as a department member. Only the Project Manager can perform management actions.
        </div>
      )}

      {/* Progress Bar */}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-3 rounded-full bg-gray-200 overflow-hidden">
          <div
            className="h-full bg-main rounded-full transition-all"
            style={{ width: `${project.progress_percent}%` }}
          />
        </div>
        <span className="text-sm font-medium">{project.progress_percent}%</span>
      </div>

      {/* Tab Navigation */}
      <div className="border-b overflow-x-auto">
        <nav className="flex gap-0 -mb-px min-w-max">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
                activeTab === tab.id
                  ? 'border-main text-main'
                  : 'border-transparent text-muted-foreground hover:text-foreground hover:border-gray-300'
              }`}
            >
              {tab.label}
              {tab.id === 'admin' && !!project.completion_requested_by && (
                <span className="inline-flex items-center justify-center w-5 h-5 text-xs font-bold text-white bg-red-500 rounded-full">
                  1
                </span>
              )}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      <div>
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Project Details */}
            <div className="border rounded-lg p-5 space-y-4">
              <h3 className="font-medium text-base">Project Details</h3>
              <dl className="space-y-3">
                <div className="flex items-start gap-2 text-sm">
                  <Building2 className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div className="flex flex-wrap gap-x-1.5">
                    <dt className="text-muted-foreground">Department:</dt>
                    <dd className="font-medium">{project.department_name || '-'}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <User className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div className="flex flex-wrap gap-x-1.5">
                    <dt className="text-muted-foreground">Manager:</dt>
                    <dd className="font-medium">{project.project_manager_name}</dd>
                  </div>
                </div>
                {project.signed_by_name && (
                  <div className="flex items-start gap-2 text-sm">
                    <User className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                    <div className="flex flex-wrap gap-x-1.5">
                      <dt className="text-muted-foreground">Signed by:</dt>
                      <dd className="font-medium">{project.signed_by_name}</dd>
                    </div>
                  </div>
                )}
                <div className="flex items-start gap-2 text-sm">
                  <Banknote className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div className="flex flex-wrap gap-x-1.5">
                    <dt className="text-muted-foreground">Budget:</dt>
                    <dd className="font-medium">{formatCurrency(project.budget)}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <Calendar className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div className="flex flex-wrap gap-x-1.5">
                    <dt className="text-muted-foreground">Timeline:</dt>
                    <dd className="font-medium">{formatDate(project.start_date)} – {formatDate(project.end_date)}</dd>
                  </div>
                </div>
                {project.completion_date && (
                  <div className="flex items-start gap-2 text-sm">
                    <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0 mt-0.5" />
                    <div className="flex flex-wrap gap-x-1.5">
                      <dt className="text-muted-foreground">Completed:</dt>
                      <dd className="font-medium">{formatDate(project.completion_date)}</dd>
                      {project.completed_by_name && <dd className="text-muted-foreground">by {project.completed_by_name}</dd>}
                    </div>
                  </div>
                )}
                {project.closure_reason && project.status === 'cancelled' && (
                  <div className="text-sm">
                    <dt className="text-muted-foreground mb-1">Closure reason:</dt>
                    <dd className="text-sm whitespace-pre-wrap text-red-700 bg-red-50 rounded p-2">{project.closure_reason}</dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Company & Additional Info */}
            <div className="border rounded-lg p-5 space-y-4">
              <h3 className="font-medium text-base">Additional Information</h3>
              <dl className="space-y-3">
                {project.company_name && (
                  <div className="text-sm">
                    <dt className="text-muted-foreground">Company</dt>
                    <dd className="font-medium mt-0.5">
                      {project.company_name}
                      {project.supplier_contact && <span className="text-muted-foreground ml-1.5">({project.supplier_contact})</span>}
                    </dd>
                  </div>
                )}
                {project.external_pm_name && (
                  <div className="text-sm">
                    <dt className="text-muted-foreground">External PM</dt>
                    <dd className="font-medium mt-0.5">
                      {project.external_pm_name}
                      {project.external_pm_contact && <span className="text-muted-foreground ml-1.5">({project.external_pm_contact})</span>}
                    </dd>
                  </div>
                )}
                {project.tender_reference && (
                  <div className="text-sm">
                    <dt className="text-muted-foreground">Tender Ref</dt>
                    <dd className="font-medium mt-0.5">{project.tender_reference}</dd>
                  </div>
                )}
                {project.award_date && (
                  <div className="text-sm">
                    <dt className="text-muted-foreground">Award Date</dt>
                    <dd className="font-medium mt-0.5">{formatDate(project.award_date)}</dd>
                  </div>
                )}
              </dl>

              {project.objectives && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-1 flex items-center gap-1">
                    <Target className="h-3.5 w-3.5" /> Objectives
                  </h4>
                  <p className="text-sm whitespace-pre-wrap">{project.objectives}</p>
                </div>
              )}

              {project.description && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-1">Description</h4>
                  <p className="text-sm whitespace-pre-wrap">{project.description}</p>
                </div>
              )}

              {project.risk_notes && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-1 flex items-center gap-1">
                    <AlertTriangle className="h-3.5 w-3.5 text-yellow-600" /> Risk Notes
                  </h4>
                  <p className="text-sm whitespace-pre-wrap">{project.risk_notes}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'milestones' && (
          <MilestonesTab 
            projectId={projectId} 
            isAdmin={isAdmin} 
            projectStatus={project.status} 
            onProjectUpdated={fetchProject} 
            project={project}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsTab projectId={projectId} isAdmin={isAdmin} projectStatus={project.status} projectManagerId={project.project_manager_id} />
        )}

        {activeTab === 'notes' && (
          <NotesTab projectId={projectId} isAdmin={isAdmin} projectStatus={project.status} projectManagerId={project.project_manager_id} />
        )}

        {activeTab === 'payments' && (
          <PaymentsTab 
            projectId={projectId} 
            isAdmin={isAdmin} 
            projectStatus={project.status} 
            project={project}
          />
        )}

        {activeTab === 'activity' && (
          <ActivityTab projectId={projectId} />
        )}

        {activeTab === 'admin' && isAdmin && (
          <div className="space-y-6">
            <h3 className="text-lg font-medium">Admin Actions</h3>

            {!!project.completion_requested_by && (
              <div className="flex items-start gap-4 p-4 rounded-lg bg-green-50 border border-green-200">
                <CheckCircle2 className="h-6 w-6 text-green-600 mt-1" />
                <div className="flex-1">
                  <div className="font-semibold text-green-900">Completion Request Pending</div>
                  <div className="text-sm text-green-700 mt-1">
                    Requested by: <span className="font-medium">{project.completion_requested_by_name || 'Project Manager'}</span>
                  </div>
                  {project.completion_notes && (
                    <div className="text-green-800 mt-2">
                      <div className="text-sm font-medium">Completion notes:</div>
                      <div className="mt-1 p-3 bg-white rounded border border-green-200 text-sm">
                        {project.completion_notes}
                      </div>
                    </div>
                  )}
                  {project.completion_rejection_reason && (
                    <div className="text-sm text-amber-700 mt-2">
                      Previous rejection: <span className="italic">{project.completion_rejection_reason}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-3 mt-4">
                    <Button
                      variant="default"
                      onClick={handleApproveCompletion}
                      disabled={processingCompletion}
                    >
                      {processingCompletion ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Check className="h-4 w-4 mr-2" />}
                      Approve Completion
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setShowRejectCompletionDialog(true)}
                      disabled={processingCompletion}
                    >
                      <X className="h-4 w-4 mr-2" />
                      Reject Request
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {!project.completion_requested_by && ['completed', 'cancelled'].includes(project.status) && (
              <div className="text-center py-8 text-muted-foreground">
                <AlertCircle className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>No pending admin actions for this project.</p>
              </div>
            )}

          </div>
        )}

        {activeTab === 'documents' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-lg font-medium">Project Documents</h3>
              {!['completed', 'cancelled'].includes(project.status) && isProjectManager && (
                <label className="cursor-pointer shrink-0">
                  <input
                    type="file"
                    className="hidden"
                    onChange={handleDocumentUpload}
                  />
                  <span className="inline-flex items-center gap-2 px-3 py-1.5 bg-main text-white rounded-md text-sm font-medium hover:bg-main/90 cursor-pointer">
                    <Upload className="h-4 w-4" />
                    Upload
                  </span>
                </label>
              )}
            </div>

            {documents.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-32 text-center border rounded-lg">
                <Paperclip className="h-8 w-8 text-muted-foreground mb-2" />
                <p className="text-sm text-muted-foreground">No documents uploaded yet</p>
              </div>
            ) : (
              <div className="space-y-2">
                {documents.map(doc => (
                  <FileDisplayRow
                    key={doc.id}
                    filename={doc.file_name}
                    type={doc.document_type}
                    uploader={doc.uploaded_by_name}
                    date={formatDate(doc.uploaded_at)}
                    downloadUrl={fileApi.getProjectFileUrl(projectId, doc.file_path.split('/').pop() || '')}
                    canDelete={false}
                    onDelete={() => {}}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Edit Project Dialog */}
      <Dialog open={showEditForm} onOpenChange={setShowEditForm}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Project</DialogTitle>
            <DialogDescription>Update project details</DialogDescription>
          </DialogHeader>
          <ProjectForm
            departments={departments}
            initialData={project}
            onSuccess={() => { setShowEditForm(false); fetchProject(); }}
            onCancel={() => setShowEditForm(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Completion Dialog */}
      <CompletionDialog
        projectId={projectId}
        projectTitle={project.title}
        open={showCompletion}
        onOpenChange={setShowCompletion}
        onCompleted={fetchProject}
      />

      <RequisitionView
        requisition={requisition}
        open={showRequisition}
        onOpenChange={setShowRequisition}
      />

      {/* Reject Completion Dialog */}
      <Dialog open={showRejectCompletionDialog} onOpenChange={setShowRejectCompletionDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Completion Request</DialogTitle>
            <DialogDescription>
              Please provide a reason for rejecting this completion request. The project manager will be notified.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">Rejection Reason</label>
              <textarea
                className="mt-1 w-full px-3 py-2 border rounded-md text-sm"
                rows={4}
                value={rejectCompletionReason}
                onChange={(e) => setRejectCompletionReason(e.target.value)}
                placeholder="Explain why this completion request is being rejected..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowRejectCompletionDialog(false)}>Cancel</Button>
              <Button
                variant="default"
                onClick={handleRejectCompletion}
                disabled={!rejectCompletionReason.trim() || processingCompletion}
              >
                {processingCompletion ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
                Reject Request
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}
