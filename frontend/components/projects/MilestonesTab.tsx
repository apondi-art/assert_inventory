'use client';

import { useState, useEffect } from 'react';
import { Milestone, MilestoneActivity, MilestoneDocument, MilestoneStatus, ProjectStatus, UserBasic, Project } from '@/lib/types';
import { milestoneApi, userApi, fileApi, staffApi } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { MobileActionMenu } from '@/components/ui/MobileActionMenu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/Dialog';
import {
  Plus, CheckCircle2, Circle, Clock, Loader2, Pencil,
  AlertCircle, Flag, User, ChevronDown, ChevronUp, Paperclip,
  Upload, FileText, Activity, Download,
} from 'lucide-react';
// ─── Config ────────────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<MilestoneStatus, { label: string; icon: React.ComponentType<{ className?: string }>; iconCls: string; bg: string; text: string }> = {
  pending:     { label: 'Pending',     icon: Circle,       iconCls: 'text-slate-300',   bg: 'bg-slate-100',  text: 'text-slate-600' },
  in_progress: { label: 'In Progress', icon: Clock,        iconCls: 'text-amber-500',   bg: 'bg-amber-100',  text: 'text-amber-700' },
  completed:   { label: 'Completed',   icon: CheckCircle2, iconCls: 'text-emerald-500', bg: 'bg-emerald-100', text: 'text-emerald-700' },
};

const ACTION_LABELS: Record<MilestoneActivity['action'], string> = {
  created:  'Milestone created',
  assigned: 'Officer assigned',
  started:  'Marked as In Progress',
  completed:'Marked as Complete',
  updated:  'Details updated',
};

const STAGE_LABELS: Record<MilestoneDocument['stage'], string> = {
  creation:   'Created',
  start:      'Started',
  completion: 'Completed',
};

function isOverdue(due: string | null, status: MilestoneStatus) {
  return !!due && status !== 'completed' && new Date(due) < new Date();
}

function fmtDate(s: string | null) {
  if (!s) return null;
  return new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function fmtDateTime(s: string) {
  return new Date(s).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// ─── File picker helper ─────────────────────────────────────────────────────────

function FilePickerList({ files, onChange }: { files: File[]; onChange: (f: File[]) => void }) {
  return (
    <div className="space-y-2">
      <label className="inline-flex items-center gap-2 cursor-pointer rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-500 hover:border-main hover:text-main transition-colors">
        <Upload className="h-3.5 w-3.5" />
        Attach documents
        <input
          type="file"
          multiple
          className="hidden"
          accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
          onChange={(e) => {
            const picked = Array.from(e.target.files || []);
            onChange([...files, ...picked]);
            e.target.value = '';
          }}
        />
      </label>
      {files.map((f, i) => (
        <div key={i} className="flex items-center gap-2 text-xs text-slate-600">
          <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <span className="flex-1 truncate">{f.name}</span>
          <button
            type="button"
            onClick={() => onChange(files.filter((_, j) => j !== i))}
            className="text-slate-400 hover:text-red-500"
          >×</button>
        </div>
      ))}
    </div>
  );
}

// ─── Props ─────────────────────────────────────────────────────────────────────

interface MilestonesTabProps {
  projectId: string;
  isAdmin?: boolean;
  projectStatus?: ProjectStatus;
  onProjectUpdated?: () => void;
  project: Project | null;
}

// ─── Main Component ─────────────────────────────────────────────────────────────

export function MilestonesTab({ projectId, isAdmin, projectStatus, onProjectUpdated, project }: MilestonesTabProps) {
  const { user } = useAuth();
  const isProjectActive = !['completed', 'cancelled'].includes(projectStatus || '');

  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<UserBasic[]>([]);

  // Create / Edit form
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Milestone | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formDue, setFormDue] = useState('');
  const [formAssignee, setFormAssignee] = useState('');
  const [formFiles, setFormFiles] = useState<File[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);

  // Action dialogs (start / complete)
  const [actionMilestone, setActionMilestone] = useState<{ milestone: Milestone; type: 'start' | 'complete' } | null>(null);
  const [actionNotes, setActionNotes] = useState('');
  const [actionFiles, setActionFiles] = useState<File[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSubmitting, setActionSubmitting] = useState(false);

  // Activity log expansion
  const [expandedActivity, setExpandedActivity] = useState<string | null>(null);
  const [expandedDocs, setExpandedDocs] = useState<string | null>(null);

  const fetchMilestones = async () => {
    try {
      const data = await milestoneApi.getByProjectId(projectId);
      setMilestones(data.milestones);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  useEffect(() => {
    fetchMilestones();
    // Issue #157: Only show department staff for milestone assignment
    if (project?.department_id) {
      staffApi.getByDepartment(project.department_id).then(d => {
        // Map staff to UserBasic format for the dropdown
        const deptUsers = d.staff
          .filter(s => s.user_id) // Only include staff with associated users
          .map(s => ({
            id: s.user_id!,
            full_name: s.full_name || 'Unknown',
            email: s.email || '',
            role: s.user_role || 'officer'
          }));
        setUsers(deptUsers);
      }).catch(() => {
        // Fallback to all users if staff API fails
        userApi.list().then(d => setUsers(d.users)).catch(() => {});
      });
    } else {
      userApi.list().then(d => setUsers(d.users)).catch(() => {});
    }
  }, [projectId, project?.department_id]);

  // ── Form helpers ──────────────────────────────────────────────────────────────

  const resetForm = () => {
    setEditing(null); setFormTitle(''); setFormDesc(''); setFormDue('');
    setFormAssignee(''); setFormFiles([]); setFormError(null);
  };

  const openCreate = () => { resetForm(); setShowForm(true); };

  const openEdit = (m: Milestone) => {
    setEditing(m);
    setFormTitle(m.title);
    setFormDesc(m.description || '');
    setFormDue(m.due_date ? m.due_date.slice(0, 10) : '');
    setFormAssignee(m.assigned_to || '');
    setFormFiles([]);
    setFormError(null);
    setShowForm(true);
  };

  const handleFormSubmit = async () => {
    if (!formTitle.trim()) { setFormError('Title is required'); return; }
    setFormSubmitting(true); setFormError(null);
    try {
      if (editing) {
        await milestoneApi.update(projectId, editing.id, {
          title: formTitle.trim(),
          description: formDesc.trim() || null,
          due_date: formDue || null,
          assigned_to: formAssignee || null,
        });
      } else {
        await milestoneApi.create(projectId, {
          title: formTitle.trim(),
          description: formDesc.trim() || undefined,
          due_date: formDue || undefined,
          assigned_to: formAssignee || undefined,
          files: formFiles.length ? formFiles : undefined,
        });
      }
      setShowForm(false); resetForm(); fetchMilestones();
    } catch (err: any) {
      setFormError(err.response?.data?.error || 'Failed to save milestone');
    } finally { setFormSubmitting(false); }
  };

  // ── Action helpers (start / complete) ────────────────────────────────────────

  const openAction = (milestone: Milestone, type: 'start' | 'complete') => {
    setActionMilestone({ milestone, type });
    setActionNotes(''); setActionFiles([]); setActionError(null);
  };

  const handleActionSubmit = async () => {
    if (!actionMilestone) return;
    setActionSubmitting(true); setActionError(null);
    try {
      const { milestone, type } = actionMilestone;
      const payload = { notes: actionNotes.trim() || undefined, files: actionFiles.length ? actionFiles : undefined };
      if (type === 'start') await milestoneApi.start(projectId, milestone.id, payload);
      else await milestoneApi.complete(projectId, milestone.id, payload);
      setActionMilestone(null);
      fetchMilestones();
      onProjectUpdated?.();
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Action failed');
    } finally { setActionSubmitting(false); }
  };

  const canAct = (m: Milestone) => {
    if (!isProjectActive) return false;
    if (isAdmin) return false; // Admin is read-only
    return m.assigned_to === user?.id || project?.project_manager_id === user?.id;
  };

  const canManage = isProjectActive && (project?.project_manager_id === user?.id);

  // ── Stats ─────────────────────────────────────────────────────────────────────

  const completed = milestones.filter(m => m.status === 'completed').length;
  const total = milestones.length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  if (loading) return (
    <div className="flex items-center justify-center h-32">
      <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
    </div>
  );

  return (
    <div className="space-y-4">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-semibold text-slate-700">Milestones</h3>
          {total > 0 && <span className="text-xs text-slate-400">{completed}/{total} completed</span>}
        </div>
        {canManage && (
          <Button size="sm" onClick={openCreate} className="gap-1">
            <Plus className="h-4 w-4" /> Add Milestone
          </Button>
        )}
      </div>

      {/* Progress bar */}
      {total > 0 && (
        <div className="flex items-center gap-3">
          <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full bg-emerald-500 rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-xs font-medium text-slate-500 w-8 text-right">{pct}%</span>
        </div>
      )}

      {/* Empty state */}
      {milestones.length === 0 && (
        <div className="flex flex-col items-center justify-center py-10 text-center rounded-xl bg-slate-50">
          <Flag className="h-7 w-7 text-slate-300 mb-2" />
          <p className="text-sm text-slate-400">No milestones yet</p>
          {isProjectActive && <p className="text-xs text-slate-400 mt-0.5">Add milestones to track key deliverables</p>}
        </div>
      )}

      {/* Milestone cards */}
      <div className="space-y-3">
        {milestones.map((m) => {
          const cfg = STATUS_CONFIG[m.status];
          const StatusIcon = cfg.icon;
          const overdue = isOverdue(m.due_date, m.status);
          const docs = m.documents || [];
          const activity = m.activity || [];
          const actExpanded = expandedActivity === m.id;
          const docsExpanded = expandedDocs === m.id;

          return (
            <div
              key={m.id}
              className={`rounded-xl border transition-colors ${
                overdue ? 'border-red-200 bg-red-50/30' : 'border-slate-100 bg-white'
              }`}
            >
              {/* Top row */}
              <div className="group flex items-start gap-3 p-4">
                {/* Icon */}
                <div className="mt-0.5 shrink-0">
                  <StatusIcon className={`h-5 w-5 ${cfg.iconCls}`} />
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium ${m.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                    {m.title}
                  </p>
                  {m.description && (
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{m.description}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${cfg.bg} ${cfg.text}`}>
                      {cfg.label}
                    </span>
                    {m.assigned_to_name && (
                      <span className="flex items-center gap-1 text-xs text-slate-500">
                        <User className="h-3 w-3" /> {m.assigned_to_name}
                      </span>
                    )}
                    {m.due_date && (
                      <span className={`text-xs ${overdue ? 'text-red-600 font-medium' : 'text-slate-400'}`}>
                        {overdue ? 'Overdue · ' : 'Due '}{fmtDate(m.due_date)}
                      </span>
                    )}
                    {m.completed_at && m.completed_by_name && (
                      <span className="text-xs text-slate-400">
                        Completed by {m.completed_by_name} · {fmtDate(m.completed_at)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {canAct(m) && m.status === 'pending' && (
                    <button
                      onClick={() => openAction(m, 'start')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-100"
                    >
                      <Clock className="h-3.5 w-3.5" /> Mark as In Progress
                    </button>
                  )}
                  {canAct(m) && m.status === 'in_progress' && (
                    <button
                      onClick={() => openAction(m, 'complete')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark as Complete
                    </button>
                  )}
                  {canManage && m.status !== 'completed' && (
                    <div className="opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                      <MobileActionMenu
                        actions={[
                          {
                            key: 'edit',
                            icon: <Pencil className="h-3.5 w-3.5" />,
                            label: 'Edit',
                            onClick: () => openEdit(m),
                            variant: 'default',
                          },
                        ]}
                      />
                    </div>
                  )}

                </div>
              </div>

              {/* Expandable footer: docs + activity */}
              {(docs.length > 0 || activity.length > 0) && (
                <div className="border-t border-slate-50 px-4 pb-1 pt-1 flex items-center gap-4">
                  {docs.length > 0 && (
                    <button
                      onClick={() => setExpandedDocs(docsExpanded ? null : m.id)}
                      className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-600 py-1.5"
                    >
                      <Paperclip className="h-3 w-3" />
                      {docs.length} document{docs.length !== 1 ? 's' : ''}
                      {docsExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    </button>
                  )}
                  {activity.length > 0 && (
                    <button
                      onClick={() => setExpandedActivity(actExpanded ? null : m.id)}
                      className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-600 py-1.5"
                    >
                      <Activity className="h-3 w-3" />
                      Activity log
                      {actExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    </button>
                  )}
                </div>
              )}

              {/* Documents list */}
              {docsExpanded && docs.length > 0 && (
                <div className="border-t border-slate-50 px-4 py-3 space-y-1.5">
                  {docs.map(doc => {
                    const filename = doc.file_path.split('/').pop() || 'document';
                    return (
                      <div key={doc.id} className="flex items-center gap-2 text-xs text-slate-600 group/doc">
                        <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="flex-1 truncate">{doc.file_name}</span>
                        <span className={`rounded-full px-1.5 py-0.5 font-medium ${
                          doc.stage === 'completion' ? 'bg-emerald-50 text-emerald-600' :
                          doc.stage === 'start' ? 'bg-amber-50 text-amber-600' :
                          'bg-slate-100 text-slate-500'
                        }`}>
                          {STAGE_LABELS[doc.stage]}
                        </span>
                        <span className="text-slate-400">{doc.uploaded_by_name}</span>
                        <a
                          href={fileApi.getMilestoneFileUrl(projectId, filename)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1 text-main hover:bg-slate-100 rounded transition-colors"
                          title="Download"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Activity log */}
              {actExpanded && activity.length > 0 && (
                <div className="border-t border-slate-50 px-4 py-3 space-y-2">
                  {activity.map(a => (
                    <div key={a.id} className="flex items-start gap-2 text-xs text-slate-500">
                      <div className="mt-0.5 h-1.5 w-1.5 rounded-full bg-slate-300 shrink-0" />
                      <div className="flex-1">
                        <span className="font-medium text-slate-700">{ACTION_LABELS[a.action]}</span>
                        {a.notes && <span className="text-slate-400"> — {a.notes}</span>}
                      </div>
                      <span className="shrink-0 text-slate-400">{a.performed_by_name} · {fmtDateTime(a.performed_at)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Create / Edit Dialog ───────────────────────────────────────────────── */}
      <Dialog open={showForm} onOpenChange={(open) => { setShowForm(open); if (!open) resetForm(); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Milestone' : 'Add Milestone'}</DialogTitle>
            <DialogDescription>
              {editing ? 'Update milestone details' : 'Add a deliverable or checkpoint to this project'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            {formError && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-600 text-sm">
                <AlertCircle className="h-4 w-4 shrink-0" />{formError}
              </div>
            )}
            <div>
              <label className="text-sm font-medium mb-1.5 block">Title <span className="text-red-500">*</span></label>
              <Input value={formTitle} onChange={e => setFormTitle(e.target.value)} placeholder="e.g. Foundation complete" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Description</label>
              <textarea
                value={formDesc}
                onChange={e => setFormDesc(e.target.value)}
                placeholder="Optional details..."
                rows={2}
                className="flex w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/30 focus-visible:border-main"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium mb-1.5 block">Due Date</label>
                <Input type="date" value={formDue} onChange={e => setFormDue(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium mb-1.5 block">Assign To</label>
                <select
                  value={formAssignee}
                  onChange={e => setFormAssignee(e.target.value)}
                  className="select-field"
                >
                  <option value="">— unassigned —</option>
                  {users.map(u => <option key={u.id} value={u.id}>{u.full_name}</option>)}
                </select>
              </div>
            </div>
            {!editing && (
              <div>
                <label className="text-sm font-medium mb-1.5 block">Supporting Documents</label>
                <FilePickerList files={formFiles} onChange={setFormFiles} />
              </div>
            )}
            <div className="flex justify-end gap-3 pt-1">
              <Button variant="outline" onClick={() => { setShowForm(false); resetForm(); }}>Cancel</Button>
              <Button onClick={handleFormSubmit} disabled={formSubmitting}>
                {formSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                {editing ? 'Save Changes' : 'Add Milestone'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Start / Complete Action Dialog ────────────────────────────────────── */}
      <Dialog open={!!actionMilestone} onOpenChange={(open) => { if (!open) setActionMilestone(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {actionMilestone?.type === 'start' ? 'Mark as In Progress' : 'Mark as Complete'}
            </DialogTitle>
            <DialogDescription>
              {actionMilestone?.type === 'start'
                ? `You are starting "${actionMilestone?.milestone.title}". Optionally add a note and attach any relevant documents.`
                : `You are completing "${actionMilestone?.milestone.title}". Please attach completion evidence if required.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            {actionError && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-600 text-sm">
                <AlertCircle className="h-4 w-4 shrink-0" />{actionError}
              </div>
            )}
            <div>
              <label className="text-sm font-medium mb-1.5 block">Notes <span className="text-slate-400 font-normal">(optional)</span></label>
              <textarea
                value={actionNotes}
                onChange={e => setActionNotes(e.target.value)}
                placeholder="Any observations or remarks..."
                rows={3}
                className="flex w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/30 focus-visible:border-main"
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Documents <span className="text-slate-400 font-normal">(optional)</span></label>
              <FilePickerList files={actionFiles} onChange={setActionFiles} />
            </div>
            <div className="flex justify-end gap-3 pt-1">
              <Button variant="outline" onClick={() => setActionMilestone(null)}>Cancel</Button>
              <Button
                onClick={handleActionSubmit}
                disabled={actionSubmitting}
                className={actionMilestone?.type === 'complete' ? 'bg-emerald-600 hover:bg-emerald-700' : ''}
              >
                {actionSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                {actionMilestone?.type === 'start' ? 'Confirm — Mark as In Progress' : 'Confirm — Mark as Complete'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>


    </div>
  );
}
