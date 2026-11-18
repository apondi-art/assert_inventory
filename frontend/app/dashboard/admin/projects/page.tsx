'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, FolderKanban, AlertTriangle, CheckCircle2, Download, AlertCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { projectApi, departmentApi } from '@/lib/api';
import { reportUtils } from '@/lib/reportUtils';
import { Project, Department } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { ProjectTable, ProjectForm } from '@/components/projects';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/Dialog';

export default function AdminProjectsPage() {
  const router = useRouter();
  const { isImplementationOfficer } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  const fetchProjects = async () => {
    try {
      const data = await projectApi.list();
      setProjects(data.projects);
    } catch (err) {
      console.error('Failed to fetch projects:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchDepartments = async () => {
    try {
      const data = await departmentApi.list();
      setDepartments(data.departments);
    } catch (err) {
      console.error('Failed to fetch departments:', err);
    }
  };

  useEffect(() => { fetchProjects(); fetchDepartments(); }, []);

  const handleEdit = (project: Project) => { setSelectedProject(project); setIsDialogOpen(true); };

  const handleSuccess = () => { setIsDialogOpen(false); setSelectedProject(null); fetchProjects(); };

  const delayed = projects.filter(p =>
    new Date(p.end_date) < new Date() && !['completed', 'cancelled'].includes(p.status)
  ).length;
  const completed = projects.filter(p => p.status === 'completed').length;
  const pendingCancellations = projects.filter(p => !!p.cancellation_requested_by).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Projects</h1>
          <p className="text-sm text-slate-500 mt-0.5">Manage all projects across departments</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => reportUtils.previewProjects()}>
            <Download className="mr-1.5 h-4 w-4" />
            Preview PDF
          </Button>
          <Button variant="outline" size="sm" onClick={() => reportUtils.downloadProjects('excel')}>
            <Download className="mr-1.5 h-4 w-4" />
            Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => reportUtils.downloadProjects('csv')}>
            <Download className="mr-1.5 h-4 w-4" />
            CSV
          </Button>
          {isImplementationOfficer && (
            <Button size="sm" onClick={() => { setSelectedProject(null); setIsDialogOpen(true); }}>
              <Plus className="mr-1.5 h-4 w-4" />
              New Project
            </Button>
          )}
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card-surface p-5 flex items-center gap-3">
          <div className="rounded-lg bg-main/10 p-2 shrink-0">
            <FolderKanban className="h-4 w-4 text-main" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">Total</p>
              <p className="text-2xl font-bold text-slate-900">{projects.length}</p>
            </div>
          </div>
        </div>
        <div className="card-surface p-5 flex items-center gap-3">
          <div className="rounded-lg bg-red-50 p-2 shrink-0">
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">Delayed</p>
              <p className="text-2xl font-bold text-slate-900">{delayed}</p>
            </div>
          </div>
        </div>
        <div className="card-surface p-5 flex items-center gap-3">
          <div className="rounded-lg bg-emerald-50 p-2 shrink-0">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">Completed</p>
              <p className="text-2xl font-bold text-slate-900">{completed}</p>
            </div>
          </div>
        </div>
        
        {/* Pending Cancellations KPI - Admin only */}
        {pendingCancellations > 0 && (
          <div className="card-surface p-5 flex items-center gap-3 border-2 border-red-200 bg-red-50/30">
            <div className="rounded-lg bg-red-100 p-2 shrink-0 animate-pulse">
              <AlertCircle className="h-4 w-4 text-red-600" />
            </div>
            <div>
              <p className="text-xs text-red-600 font-semibold">Pending Cancellations</p>
              <p className="mt-0.5 text-2xl font-bold text-red-700">{pendingCancellations}</p>
              <p className="text-xs text-red-500 mt-1">Require approval</p>
            </div>
          </div>
        )}
      </div>

      {/* Table */}
      <Card>
        <CardContent className="pt-5">
          <ProjectTable
            projects={projects}
            loading={loading}
            showDepartment={true}
            onEdit={handleEdit}
            onRowClick={(project) => router.push(`/dashboard/admin/projects/${project.id}`)}
          />
        </CardContent>
      </Card>

      {/* Edit / Create dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedProject ? 'Edit Project' : 'Create New Project'}</DialogTitle>
            <DialogDescription>
              {selectedProject ? 'Update project details' : 'Fill in the project details below'}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <ProjectForm
              departments={departments}
              onSuccess={handleSuccess}
              onCancel={() => setIsDialogOpen(false)}
              initialData={selectedProject || undefined}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
