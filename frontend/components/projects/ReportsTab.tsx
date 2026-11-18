'use client';

import { useState, useEffect } from 'react';
import { ProjectReport, ReportType, ProjectStatus } from '@/lib/types';
import { reportApi, projectApi } from '@/lib/api';
import { FileUploadField } from '@/components/ui/FileUploadField';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/Dialog';
import { Plus, FileText, Loader2, AlertCircle, Pencil } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

const reportTypeLabels: Record<ReportType, string> = {
  site_visit: 'Site Visit',
  progress: 'Progress',
  completion: 'Completion',
  other: 'Other',
};

const reportTypeColors: Record<ReportType, { bg: string; text: string }> = {
  site_visit: { bg: 'bg-purple-100', text: 'text-purple-800' },
  progress: { bg: 'bg-blue-100', text: 'text-blue-800' },
  completion: { bg: 'bg-green-100', text: 'text-green-800' },
  other: { bg: 'bg-gray-100', text: 'text-gray-800' },
};

interface ReportsTabProps {
  projectId: string;
  isAdmin?: boolean;
  projectStatus?: ProjectStatus;
  projectManagerId?: string | null;
}

export function ReportsTab({ projectId, projectStatus, projectManagerId }: ReportsTabProps) {
  const { user } = useAuth();
  const isProjectActive = !['completed', 'cancelled'].includes(projectStatus || '');
  const isProjectManager = projectManagerId === user?.id;
  const [reports, setReports] = useState<ProjectReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingReport, setEditingReport] = useState<ProjectReport | null>(null);
  const [formData, setFormData] = useState({
    report_type: 'progress' as ReportType,
    title: '',
    content: '',
    report_date: new Date().toISOString().split('T')[0],
  });
  const [attachments, setAttachments] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchReports = async () => {
    try {
      const data = await reportApi.getByProjectId(projectId);
      setReports(data.reports);
    } catch (err) {
      console.error('Failed to fetch reports:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [projectId]);

  const resetForm = () => {
    setFormData({ report_type: 'progress', title: '', content: '', report_date: new Date().toISOString().split('T')[0] });
    setAttachments([]);
    setEditingReport(null);
    setError(null);
  };

  const handleEdit = (report: ProjectReport) => {
    setEditingReport(report);
    setFormData({
      report_type: report.report_type,
      title: report.title,
      content: report.content,
      report_date: report.report_date,
    });
    setShowForm(true);
  };

  const handleSubmit = async () => {
    if (!formData.title || !formData.content) {
      setError('Title and content are required');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      if (editingReport) {
        await reportApi.update(projectId, editingReport.id, formData);
      } else {
        await reportApi.create(projectId, formData);
      }
      // Upload attachments as project documents
      for (const file of attachments) {
        await projectApi.uploadDocument(projectId, file, 'report');
      }
      setShowForm(false);
      resetForm();
      fetchReports();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to save report');
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-32">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium">Reports</h3>
        {isProjectActive && isProjectManager && (
          <Button size="sm" onClick={() => { resetForm(); setShowForm(true); }} className="gap-1">
            <Plus className="h-4 w-4" />
            New Report
          </Button>
        )}
      </div>

      {reports.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-32 text-center border rounded-lg">
          <FileText className="h-8 w-8 text-muted-foreground mb-2" />
          <p className="text-sm text-muted-foreground">No reports yet</p>
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((report) => (
            <div key={report.id} className="border rounded-lg p-4">
              <div className="flex items-start justify-between">
                <div
                  className="flex-1 cursor-pointer"
                  onClick={() => setExpandedId(expandedId === report.id ? null : report.id)}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{report.title}</span>
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${reportTypeColors[report.report_type].bg} ${reportTypeColors[report.report_type].text}`}>
                      {reportTypeLabels[report.report_type]}
                    </span>
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">
                    By {report.reporting_officer_name} on {formatDate(report.report_date)}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {isProjectActive && isProjectManager && (
                    <Button size="sm" variant="ghost" onClick={() => handleEdit(report)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                  )}

                </div>
              </div>
              {expandedId === report.id && (
                <div className="mt-3 pt-3 border-t text-sm whitespace-pre-wrap">
                  {report.content}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Dialog open={showForm} onOpenChange={(open) => { setShowForm(open); if (!open) resetForm(); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingReport ? 'Edit Report' : 'New Report'}</DialogTitle>
            <DialogDescription>
              {editingReport ? 'Update report details' : 'Create a new report for this project'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            {error && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-600 text-sm">
                <AlertCircle className="h-4 w-4" />{error}
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium mb-1.5 block">Report Type</label>
                <select
                  value={formData.report_type}
                  onChange={(e) => setFormData({ ...formData, report_type: e.target.value as ReportType })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="progress">Progress</option>
                  <option value="site_visit">Site Visit</option>
                  <option value="completion">Completion</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="text-sm font-medium mb-1.5 block">Report Date</label>
                <Input
                  type="date"
                  value={formData.report_date}
                  onChange={(e) => setFormData({ ...formData, report_date: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Title</label>
              <Input
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="Report title"
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Content</label>
              <textarea
                value={formData.content}
                onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                placeholder="Write the report content..."
                rows={6}
                className="flex min-h-[120px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            <FileUploadField files={attachments} onChange={setAttachments} />
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => { setShowForm(false); resetForm(); }}>Cancel</Button>
              <Button onClick={handleSubmit} disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                {editingReport ? 'Update' : 'Create'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>


    </div>
  );
}
