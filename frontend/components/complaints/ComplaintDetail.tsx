'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Complaint, ComplaintStatus, ComplaintPriority, ComplaintAttachment, CommitteeMember } from '@/lib/types';
import { complaintApi, fileApi } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/contexts/AuthContext';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/Dialog';
import {
  ArrowLeft, Loader2, User, Building2, MapPin, Map, Phone, Mail,
  FileText, Upload, Paperclip, CheckCircle2, AlertCircle,
  XCircle, Plus, X, Download, Eye, Users, Edit3, CheckCircle,
} from 'lucide-react';
import { PhoneInput } from '@/components/ui/PhoneInput';

const statusColors: Record<ComplaintStatus, { bg: string; text: string }> = {
  submitted: { bg: 'bg-blue-100', text: 'text-blue-800' },
  resolved: { bg: 'bg-green-100', text: 'text-green-800' },
  closed: { bg: 'bg-gray-100', text: 'text-gray-800' },
};

const statusLabels: Record<ComplaintStatus, string> = {
  submitted: 'Submitted',
  resolved: 'Resolved',
  closed: 'Closed',
};

const priorityColors: Record<ComplaintPriority, { bg: string; text: string }> = {
  low: { bg: 'bg-slate-100', text: 'text-slate-700' },
  medium: { bg: 'bg-blue-100', text: 'text-blue-700' },
  high: { bg: 'bg-orange-100', text: 'text-orange-700' },
  urgent: { bg: 'bg-red-100', text: 'text-red-700' },
};

const priorityLabels: Record<ComplaintPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

type Tab = 'overview' | 'handling' | 'resolution' | 'documents' | 'activity';

interface ComplaintDetailProps {
  complaintId: string;
  backUrl: string;
}

export function ComplaintDetail({ complaintId, backUrl }: ComplaintDetailProps) {
  const router = useRouter();
  const { isAdmin, isComplaintOfficer } = useAuth();
  
  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [attachments, setAttachments] = useState<ComplaintAttachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [actionError, setActionError] = useState('');
  const [activeTab, setActiveTab] = useState<Tab>('overview');

  const [showResolveDialog, setShowResolveDialog] = useState(false);
  const [showCloseDialog, setShowCloseDialog] = useState(false);
  const [showCommitteeDialog, setShowCommitteeDialog] = useState(false);
  const [showHandlingNotesDialog, setShowHandlingNotesDialog] = useState(false);
  const [viewingAttachment, setViewingAttachment] = useState<ComplaintAttachment | null>(null);

  const [resolutionDetails, setResolutionDetails] = useState('');
  const [resolveFiles, setResolveFiles] = useState<File[]>([]);
  const [closeComment, setCloseComment] = useState('');
  
  // Committee member form
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState('');
  const [newMemberContact, setNewMemberContact] = useState('');
  const [editingMemberIndex, setEditingMemberIndex] = useState<number | null>(null);
  const [showEditCommitteeDialog, setShowEditCommitteeDialog] = useState(false);
  
  // Handling notes
  const [handlingNotes, setHandlingNotes] = useState('');

  const fetchComplaint = async () => {
    try {
      const data = await complaintApi.getById(complaintId);
      setComplaint(data.complaint);
      setAttachments(data.complaint.attachments || []);
      setHandlingNotes(data.complaint.handling_notes || '');
      setActionError('');
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to load complaint details. Please refresh the page.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComplaint();
  }, [complaintId]);

  const handleDownload = async (attachment: ComplaintAttachment) => {
    try {
      const filename = attachment.file_path.split('/').pop() || '';
      const token = localStorage.getItem('token');
      const response = await fetch(fileApi.getComplaintFileUrl(complaintId, filename), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      
      if (!response.ok) throw new Error('Download failed');
      
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to download file. Please try again.'));
    }
  };

  const handleResolve = async () => {
    if (!resolutionDetails) return;
    setSending(true);
    setActionError('');
    try {
      const documentInfos = [];
      const failedUploads: string[] = [];
      for (const file of resolveFiles) {
        try {
          const result = await complaintApi.uploadAttachment(complaintId, file, 'Resolution document', 'resolution');
          documentInfos.push({
            file_path: result.attachment.file_path,
            description: 'Resolution document',
          });
} catch {
            failedUploads.push(file.name);
          }
      }

      if (failedUploads.length > 0 && documentInfos.length === 0) {
        setActionError(`Failed to upload resolution document(s): ${failedUploads.join(', ')}. Please try again.`);
        setSending(false);
        return;
      }
      
      await complaintApi.resolve(complaintId, resolutionDetails, documentInfos);
      
      setShowResolveDialog(false);
      setResolutionDetails('');
      setResolveFiles([]);
      fetchComplaint();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to resolve complaint. Please try again.'));
    } finally {
      setSending(false);
    }
  };

  const handleClose = async () => {
    setSending(true);
    setActionError('');
    try {
      await complaintApi.close(complaintId, closeComment);
      setShowCloseDialog(false);
      setCloseComment('');
      fetchComplaint();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to close complaint. Please try again.'));
    } finally {
      setSending(false);
    }
  };

  const handleAddCommitteeMember = async () => {
    if (!newMemberName.trim()) return;
    setSending(true);
    setActionError('');
    try {
      const member: CommitteeMember = {
        name: newMemberName.trim(),
        role: newMemberRole.trim() || undefined,
        contact: newMemberContact.trim() || undefined,
      };
      await complaintApi.addCommitteeMember(complaintId, member);
      setNewMemberName('');
      setNewMemberRole('');
      setNewMemberContact('');
      setShowCommitteeDialog(false);
      fetchComplaint();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to add committee member. Please try again.'));
    } finally {
      setSending(false);
    }
  };

  const handleRemoveCommitteeMember = async (index: number) => {
    if (!confirm('Are you sure you want to remove this committee member?')) return;
    setSending(true);
    setActionError('');
    try {
      await complaintApi.removeCommitteeMember(complaintId, index);
      fetchComplaint();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to remove committee member. Please try again.'));
    } finally {
      setSending(false);
    }
  };

  const handleEditCommitteeMember = async () => {
    if (editingMemberIndex === null || !newMemberName.trim()) return;
    setSending(true);
    setActionError('');
    try {
      const member: CommitteeMember = {
        name: newMemberName.trim(),
        role: newMemberRole.trim() || undefined,
        contact: newMemberContact.trim() || undefined,
      };
      await complaintApi.updateCommitteeMember(complaintId, editingMemberIndex, member);
      setNewMemberName('');
      setNewMemberRole('');
      setNewMemberContact('');
      setEditingMemberIndex(null);
      setShowEditCommitteeDialog(false);
      fetchComplaint();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to update committee member. Please try again.'));
    } finally {
      setSending(false);
    }
  };

  const openEditDialog = (index: number, member: CommitteeMember) => {
    setEditingMemberIndex(index);
    setNewMemberName(member.name);
    setNewMemberRole(member.role || '');
    setNewMemberContact(member.contact || '');
    setShowEditCommitteeDialog(true);
  };

  const handleUpdateHandlingNotes = async () => {
    setSending(true);
    setActionError('');
    try {
      await complaintApi.updateHandlingInfo(complaintId, { handling_notes: handlingNotes });
      setShowHandlingNotesDialog(false);
      fetchComplaint();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to update handling notes. Please try again.'));
    } finally {
      setSending(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'submission' | 'resolution' | 'supporting_evidence' | 'other' = 'supporting_evidence') => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setActionError('');
    try {
      for (const file of Array.from(files)) {
        await complaintApi.uploadAttachment(complaintId, file, file.name, type);
      }
      fetchComplaint();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to upload file. Please try again.'));
    }
  };

  const handleDeleteAttachment = async (attachmentId: number) => {
    if (!confirm('Are you sure you want to delete this attachment?')) return;
    setActionError('');
    try {
      await complaintApi.deleteAttachment(complaintId, attachmentId);
      fetchComplaint();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to delete attachment. Please try again.'));
    }
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const resolutionDocs = attachments.filter(a => a.type === 'resolution');

  const tabs: { id: Tab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'handling', label: 'Handling' },
    { id: 'resolution', label: 'Resolution' },
    { id: 'documents', label: 'Documents' },
    { id: 'activity', label: 'Activity Log' },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-main" />
      </div>
    );
  }

  if (!complaint) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">Complaint not found</p>
        <Button variant="outline" className="mt-4" onClick={() => router.push(backUrl)}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Go Back
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Action Error Banner */}
      {actionError && (
        <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
          <AlertCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm text-red-700">{actionError}</p>
          </div>
          <button
            onClick={() => setActionError('')}
            className="text-red-400 hover:text-red-600"
          >
            <XCircle className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="space-y-3">
        <button
          onClick={() => router.push(backUrl)}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Complaints
        </button>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">{complaint.complaint_number}</h1>
              <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[complaint.status].bg} ${statusColors[complaint.status].text}`}>
                {statusLabels[complaint.status]}
              </span>
              <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${priorityColors[complaint.priority].bg} ${priorityColors[complaint.priority].text}`}>
                {priorityLabels[complaint.priority]}
              </span>
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              {complaint.category_name && <span className="mr-3">{complaint.category_name}</span>}
              Created {formatDate(complaint.created_at)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isComplaintOfficer && complaint.status === 'submitted' && (
              <Button size="sm" onClick={() => setShowResolveDialog(true)}>
                <CheckCircle2 className="h-4 w-4 mr-1" />
                Mark Resolved
              </Button>
            )}
            {isAdmin && complaint.status === 'resolved' && (
              <Button size="sm" variant="outline" onClick={() => setShowCloseDialog(true)}>
                <XCircle className="h-4 w-4 mr-1" />
                Close
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Status Progress */}
      <div className="flex items-center gap-2 p-4 bg-slate-50 rounded-lg border overflow-x-auto">
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full ${statusColors.submitted.bg} ${statusColors.submitted.text} shrink-0 ${complaint.status === 'submitted' ? 'ring-2 ring-offset-2 ring-main' : ''}`}>
          <FileText className="h-3.5 w-3.5" />
          <span className="text-xs font-medium">Submitted</span>
        </div>
        <div className="h-0.5 w-12 bg-slate-300 shrink-0" />
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full ${statusColors.resolved.bg} ${statusColors.resolved.text} shrink-0 ${complaint.status === 'resolved' ? 'ring-2 ring-offset-2 ring-main' : ''}`}>
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span className="text-xs font-medium">Resolved</span>
        </div>
        <div className="h-0.5 w-12 bg-slate-300 shrink-0" />
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full ${statusColors.closed.bg} ${statusColors.closed.text} shrink-0 ${complaint.status === 'closed' ? 'ring-2 ring-offset-2 ring-main' : ''}`}>
          <XCircle className="h-3.5 w-3.5" />
          <span className="text-xs font-medium">Closed</span>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="border-b overflow-x-auto">
        <nav className="flex gap-0 -mb-px min-w-max">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'border-main text-main'
                  : 'border-transparent text-muted-foreground hover:text-foreground hover:border-gray-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      <div>
        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Complaint Details */}
            <div className="border rounded-lg p-5 space-y-4">
              <h3 className="font-medium text-lg">Complaint Details</h3>
              <div className="space-y-3">
                <div className="text-sm">
                  <span className="text-muted-foreground">Description:</span>
                  <p className="mt-1 whitespace-pre-wrap">{complaint.description}</p>
                </div>
                
                {complaint.location?.address && (
                  <div className="flex items-start gap-2 text-sm">
                    <MapPin className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                    <div className="flex flex-wrap gap-x-1.5">
                      <span className="text-muted-foreground">Location:</span>
                      <span className="font-medium">{complaint.location.address}</span>
                    </div>
                  </div>
                )}

                {complaint.location?.ward && (
                  <div className="flex items-start gap-2 text-sm">
                    <Map className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                    <div className="flex flex-wrap gap-x-1.5">
                      <span className="text-muted-foreground">Ward:</span>
                      <span className="font-medium">{complaint.location.ward}</span>
                    </div>
                  </div>
                )}

                {complaint.department_name && (
                  <div className="flex items-start gap-2 text-sm">
                    <Building2 className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                    <div className="flex flex-wrap gap-x-1.5">
                      <span className="text-muted-foreground">Department:</span>
                      <span className="font-medium">{complaint.department_name}</span>
                    </div>
                  </div>
                )}

                <div className="flex items-start gap-2 text-sm">
                  <User className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div className="flex flex-wrap gap-x-1.5">
                    <span className="text-muted-foreground">Complaint Officer:</span>
                    <span className="font-medium">{complaint.complaint_officer_name || 'Not Assigned'}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Citizen Information */}
            <div className="border rounded-lg p-5 space-y-4">
              <h3 className="font-medium text-lg">Citizen Information</h3>
              <div className="space-y-3">
                <div className="flex items-start gap-2 text-sm">
                  <User className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div className="flex flex-wrap gap-x-1.5">
                    <span className="text-muted-foreground">Name:</span>
                    <span className="font-medium">{complaint.citizen_contact?.name || '-'}</span>
                  </div>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <Phone className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div className="flex flex-wrap gap-x-1.5">
                    <span className="text-muted-foreground">Phone:</span>
                    <span className="font-medium">{complaint.citizen_contact?.phone || '-'}</span>
                  </div>
                </div>
                {complaint.citizen_contact?.email && (
                  <div className="flex items-start gap-2 text-sm">
                    <Mail className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                    <div className="flex flex-wrap gap-x-1.5">
                      <span className="text-muted-foreground">Email:</span>
                      <span className="font-medium break-all">{complaint.citizen_contact.email}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* HANDLING TAB */}
        {activeTab === 'handling' && (
          <div className="space-y-6">
            {/* Committee Members */}
            <div className="border rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-medium text-lg flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Committee Members
                </h3>
                {isComplaintOfficer && complaint.status === 'submitted' && (
                  <Button size="sm" variant="outline" onClick={() => setShowCommitteeDialog(true)}>
                    <Plus className="h-4 w-4 mr-1" />
                    Add Member
                  </Button>
                )}
              </div>
              
              {(!complaint.committee_members || complaint.committee_members.length === 0) ? (
                <p className="text-sm text-muted-foreground">No committee members assigned</p>
              ) : (
                <div className="space-y-2">
                  {complaint.committee_members.map((member, index) => (
                    <div key={index} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-blue-100 rounded-lg">
                          <User className="h-4 w-4 text-blue-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium">{member.name}</p>
                          {member.role && <p className="text-xs text-muted-foreground">{member.role}</p>}
                          {member.contact && <p className="text-xs text-slate-500">{member.contact}</p>}
                        </div>
                      </div>
                      {isComplaintOfficer && complaint.status === 'submitted' && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => openEditDialog(index, member)}
                            className="p-1.5 text-slate-400 hover:text-blue-500"
                            disabled={sending}
                            title="Edit member"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleRemoveCommitteeMember(index)}
                            className="p-1.5 text-slate-400 hover:text-red-500"
                            disabled={sending}
                            title="Remove member"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Handling Notes */}
            <div className="border rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-medium text-lg">Handling Notes</h3>
                {isComplaintOfficer && complaint.status === 'submitted' && (
                  <Button size="sm" variant="outline" onClick={() => setShowHandlingNotesDialog(true)}>
                    <Edit3 className="h-4 w-4 mr-1" />
                    Edit
                  </Button>
                )}
              </div>
              
              {complaint.handling_notes ? (
                <div className="p-3 bg-slate-50 rounded-lg">
                  <p className="text-sm whitespace-pre-wrap">{complaint.handling_notes}</p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No handling notes</p>
              )}
            </div>
          </div>
        )}

        {/* RESOLUTION TAB */}
        {activeTab === 'resolution' && (
          <div className="space-y-6">
            {(complaint.status === 'resolved' || complaint.status === 'closed') ? (
              <>
                <div className="border rounded-lg p-5 space-y-4 bg-green-50/50">
                  <h3 className="font-medium text-lg flex items-center gap-2">
                    <CheckCircle className="h-5 w-5 text-green-600" />
                    Resolution Details
                  </h3>
                  
                  {complaint.resolution_details && (
                    <div className="p-3 bg-white rounded-lg border">
                      <p className="text-sm whitespace-pre-wrap">{complaint.resolution_details}</p>
                    </div>
                  )}
                  
                  {complaint.resolved_by_name && (
                    <p className="text-sm text-muted-foreground">
                      Resolved by {complaint.resolved_by_name} on {formatDate(complaint.resolved_at || null)}
                    </p>
                  )}
                </div>

                {/* Resolution Documents - Contextual View */}
                {resolutionDocs.length > 0 && (
                  <div className="border rounded-lg p-5 space-y-4">
                    <h3 className="font-medium text-lg">Resolution Documents Only ({resolutionDocs.length})</h3>
                    <div className="space-y-2">
                      {resolutionDocs.map(doc => (
                        <div key={doc.id} className="flex items-center justify-between gap-3 p-3 bg-slate-50 rounded-lg">
                          <div className="flex items-center gap-3 min-w-0">
                            <FileText className="h-5 w-5 text-green-600 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">{doc.file_path.split('/').pop()}</p>
                              <p className="text-xs text-muted-foreground">{formatDate(doc.created_at)}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => setViewingAttachment(doc)}
                              className="p-1.5 text-muted-foreground hover:text-main"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDownload(doc)}
                              className="p-1.5 text-muted-foreground hover:text-main"
                            >
                              <Download className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center justify-center h-64 text-center border rounded-lg border-dashed">
                <CheckCircle2 className="h-12 w-12 text-muted-foreground mb-4" />
                <p className="text-muted-foreground">Complaint has not been resolved yet</p>
                {isComplaintOfficer && complaint.status === 'submitted' && (
                  <Button className="mt-4" onClick={() => setShowResolveDialog(true)}>
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                    Mark as Resolved
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {/* DOCUMENTS TAB */}
        {activeTab === 'documents' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-lg font-medium">All Attachments ({attachments.length})</h3>
              {isComplaintOfficer && complaint.status === 'submitted' && (
                <label className="cursor-pointer shrink-0">
                  <input type="file" multiple className="hidden" onChange={(e) => handleFileUpload(e, 'supporting_evidence')} />
                  <span className="inline-flex items-center gap-2 px-3 py-1.5 bg-main text-white rounded-md text-sm font-medium hover:bg-main/90 cursor-pointer">
                    <Upload className="h-4 w-4" />
                    Upload
                  </span>
                </label>
              )}
            </div>

            <p className="text-sm text-muted-foreground">
              Includes resolution documents, submissions, and supporting evidence
            </p>

            {attachments.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-32 text-center border rounded-lg">
                <Paperclip className="h-8 w-8 text-muted-foreground mb-2" />
                <p className="text-sm text-muted-foreground">No attachments uploaded yet</p>
              </div>
            ) : (
              <div className="space-y-2">
                {attachments.map(att => (
                  <div key={att.id} className="flex items-center justify-between gap-3 p-3 bg-slate-50 rounded-lg">
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium truncate">{att.file_path.split('/').pop()}</p>
                          <span className={`inline-flex shrink-0 px-2 py-0.5 text-xs font-medium rounded-full ${
                            att.type === 'resolution'
                              ? 'bg-green-100 text-green-700'
                              : att.type === 'submission'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-slate-100 text-slate-700'
                          }`}>
                            {att.type === 'resolution' ? 'Resolution' : att.type === 'submission' ? 'Submission' : 'Supporting'}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">{formatDate(att.created_at)}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => setViewingAttachment(att)}
                        className="p-1.5 text-muted-foreground hover:text-main"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDownload(att)}
                        className="p-1.5 text-muted-foreground hover:text-main"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      {isComplaintOfficer && complaint.status === 'submitted' && (
                        <button
                          onClick={() => handleDeleteAttachment(att.id)}
                          className="p-1.5 text-muted-foreground hover:text-red-500"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ACTIVITY TAB */}
        {activeTab === 'activity' && (
          <div className="border rounded-lg p-5 space-y-4">
            <h3 className="font-medium text-lg">Activity Log</h3>
            {complaint.activity && complaint.activity.length > 0 ? (
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {complaint.activity.map((item, idx) => (
                  <div key={idx} className="text-sm border-l-2 border-slate-200 pl-3">
                    <p className="font-medium">{item.action.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}</p>
                    <p className="text-muted-foreground text-xs">
                      {item.actor_name || 'System'} - {formatDate(item.created_at)}
                    </p>
                    {item.comment && <p className="text-xs text-slate-600 mt-1">{item.comment}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No activity recorded</p>
            )}
          </div>
        )}
      </div>

      {/* Resolve Dialog */}
      <Dialog open={showResolveDialog} onOpenChange={setShowResolveDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-full bg-green-100">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <DialogTitle>Mark as Resolved</DialogTitle>
                <DialogDescription>Provide resolution details and attach supporting documents</DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="space-y-5 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-2">
                <FileText className="h-4 w-4 text-slate-500" />
                Resolution Details <span className="text-red-500">*</span>
              </label>
              <textarea
                className="flex w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/40 focus-visible:border-main min-h-[120px] resize-y"
                value={resolutionDetails}
                onChange={(e) => setResolutionDetails(e.target.value)}
                placeholder="Describe how the complaint was resolved..."
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-2">
                <Upload className="h-4 w-4 text-slate-500" />
                Resolution Documents <span className="text-red-500">*</span>
              </label>
              <div
                onClick={() => document.getElementById('resolve-files')?.click()}
                className="border-2 border-dashed border-slate-200 rounded-lg p-4 text-center cursor-pointer hover:border-main/50 transition-colors"
              >
                <Upload className="h-6 w-6 mx-auto text-slate-400 mb-2" />
                <p className="text-sm text-slate-600">
                  Click to upload resolution documents
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  At least one document required
                </p>
                <input
                  id="resolve-files"
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) {
                      setResolveFiles(Array.from(e.target.files));
                    }
                  }}
                />
              </div>
              {resolveFiles.length > 0 && (
                <div className="space-y-2 mt-2">
                  {resolveFiles.map((file, index) => (
                    <div key={index} className="flex items-center justify-between p-2 bg-slate-50 rounded-lg">
                      <span className="text-sm text-slate-700 truncate">{file.name}</span>
                      <button
                        type="button"
                        onClick={() => setResolveFiles(prev => prev.filter((_, i) => i !== index))}
                        className="text-slate-400 hover:text-red-500"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button 
              variant="outline" 
              onClick={() => { 
                setShowResolveDialog(false); 
                setResolutionDetails('');
                setResolveFiles([]);
              }}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button 
              onClick={handleResolve} 
              disabled={!resolutionDetails || resolveFiles.length === 0 || sending} 
              className="flex-1"
            >
              {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Mark Resolved
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Close Dialog */}
      <Dialog open={showCloseDialog} onOpenChange={setShowCloseDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-full bg-gray-100">
                <XCircle className="h-5 w-5 text-gray-600" />
              </div>
              <div>
                <DialogTitle>Close Complaint</DialogTitle>
                <DialogDescription>Add a closing comment (optional)</DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Closing Comment</label>
              <textarea
                className="flex w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/40 focus-visible:border-main min-h-[80px] resize-y"
                value={closeComment}
                onChange={(e) => setCloseComment(e.target.value)}
                placeholder="Optional closing remarks..."
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowCloseDialog(false)} className="flex-1">Cancel</Button>
            <Button onClick={handleClose} disabled={sending} className="flex-1">
              {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Close Complaint
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Committee Member Dialog */}
      <Dialog open={showCommitteeDialog} onOpenChange={setShowCommitteeDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-full bg-blue-100">
                <Users className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <DialogTitle>Add Committee Member</DialogTitle>
                <DialogDescription>Add a committee member to this complaint</DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Name <span className="text-red-500">*</span></label>
              <input
                type="text"
                className="flex w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/40 focus-visible:border-main"
                value={newMemberName}
                onChange={(e) => setNewMemberName(e.target.value)}
                placeholder="Enter member name"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Role <span className="text-slate-400 font-normal">(Optional)</span></label>
              <input
                type="text"
                className="flex w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/40 focus-visible:border-main"
                value={newMemberRole}
                onChange={(e) => setNewMemberRole(e.target.value)}
                placeholder="e.g., Committee Chair"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Contact <span className="text-slate-400 font-normal">(Optional)</span></label>
              <PhoneInput
                value={newMemberContact}
                onChange={(value) => setNewMemberContact(value || '')}
                placeholder="Phone number"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setShowCommitteeDialog(false);
                setNewMemberName('');
                setNewMemberRole('');
                setNewMemberContact('');
              }}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              onClick={handleAddCommitteeMember}
              disabled={!newMemberName.trim() || sending}
              className="flex-1"
            >
              {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add Member
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Committee Member Dialog */}
      <Dialog open={showEditCommitteeDialog} onOpenChange={setShowEditCommitteeDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-full bg-blue-100">
                <Edit3 className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <DialogTitle>Edit Committee Member</DialogTitle>
                <DialogDescription>Update committee member details</DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Name <span className="text-red-500">*</span></label>
              <input
                type="text"
                className="flex w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/40 focus-visible:border-main"
                value={newMemberName}
                onChange={(e) => setNewMemberName(e.target.value)}
                placeholder="Enter member name"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Role <span className="text-slate-400 font-normal">(Optional)</span></label>
              <input
                type="text"
                className="flex w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/40 focus-visible:border-main"
                value={newMemberRole}
                onChange={(e) => setNewMemberRole(e.target.value)}
                placeholder="e.g., Committee Chair"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Contact <span className="text-slate-400 font-normal">(Optional)</span></label>
              <PhoneInput
                value={newMemberContact}
                onChange={(value) => setNewMemberContact(value || '')}
                placeholder="Phone number"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setShowEditCommitteeDialog(false);
                setEditingMemberIndex(null);
                setNewMemberName('');
                setNewMemberRole('');
                setNewMemberContact('');
              }}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              onClick={handleEditCommitteeMember}
              disabled={!newMemberName.trim() || sending}
              className="flex-1"
            >
              {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Handling Notes Dialog */}
      <Dialog open={showHandlingNotesDialog} onOpenChange={setShowHandlingNotesDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-full bg-violet-100">
                <Edit3 className="h-5 w-5 text-violet-600" />
              </div>
              <div>
                <DialogTitle>Edit Handling Notes</DialogTitle>
                <DialogDescription>Add notes about how this complaint is being handled</DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Handling Notes</label>
              <textarea
                className="flex w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/40 focus-visible:border-main min-h-[150px] resize-y"
                value={handlingNotes}
                onChange={(e) => setHandlingNotes(e.target.value)}
                placeholder="Enter handling notes..."
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowHandlingNotesDialog(false)} className="flex-1">Cancel</Button>
            <Button onClick={handleUpdateHandlingNotes} disabled={sending} className="flex-1">
              {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Notes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Attachment Preview Dialog */}
      <Dialog open={!!viewingAttachment} onOpenChange={(open) => { if (!open) setViewingAttachment(null); }}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>Attachment Preview</DialogTitle>
          </DialogHeader>
          {viewingAttachment && (
            <AttachmentPreview 
              complaintId={complaintId} 
              attachment={viewingAttachment} 
            />
          )}
          <DialogFooter className="flex justify-between">
            <Button variant="outline" onClick={() => setViewingAttachment(null)}>
              Close
            </Button>
            {viewingAttachment && (
              <Button onClick={() => handleDownload(viewingAttachment)}>
                <Download className="h-4 w-4 mr-2" />
                Download
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AttachmentPreview({ complaintId, attachment }: { complaintId: string; attachment: ComplaintAttachment }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  const filename = attachment.file_path.split('/').pop() || '';
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const isPreviewable = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'pdf'].includes(ext);

  useEffect(() => {
    if (!isPreviewable) {
      setLoading(false);
      return;
    }

    const fetchFile = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : '';
        const response = await fetch(fileApi.getComplaintFileUrl(complaintId, filename), {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        
        if (!response.ok) throw new Error('Failed to load file');
        
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        setObjectUrl(url);
      } catch (err) {
        setError('Failed to load preview');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchFile();

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [complaintId, filename, isPreviewable]);

  if (!isPreviewable) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[400px] bg-slate-50 rounded-lg">
        <FileText className="h-16 w-16 text-muted-foreground mb-4" />
        <p className="text-lg font-medium mb-2">{filename}</p>
        <p className="text-sm text-muted-foreground">Preview not available for this file type</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[400px] bg-slate-50 rounded-lg">
        <Loader2 className="h-8 w-8 animate-spin text-main" />
      </div>
    );
  }

  if (error || !objectUrl) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[400px] bg-slate-50 rounded-lg">
        <AlertCircle className="h-16 w-16 text-red-500 mb-4" />
        <p className="text-lg font-medium mb-2">Failed to load preview</p>
        <p className="text-sm text-muted-foreground">{error}</p>
      </div>
    );
  }

  if (ext === 'pdf') {
    return (
      <div className="flex-1 min-h-[400px] bg-slate-50 rounded-lg overflow-hidden">
        <iframe
          src={objectUrl}
          className="w-full h-full min-h-[400px]"
          title={filename}
        />
      </div>
    );
  }

  return (
    <div className="flex-1 flex items-center justify-center min-h-[400px] bg-slate-50 rounded-lg overflow-hidden p-4">
      <img
        src={objectUrl}
        alt={filename}
        className="max-w-full max-h-[400px] object-contain"
      />
    </div>
  );
}