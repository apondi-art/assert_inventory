'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, FolderKanban, Building2, CheckCircle2, ChevronDown } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { projectApi, departmentApi, requisitionApi } from '@/lib/api';
import { Project, Department, Requisition } from '@/lib/types';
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

export default function UserProjectsPage() {
  const router = useRouter();
  const { isImplementationOfficer } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [implementationRequisitions, setImplementationRequisitions] = useState<Requisition[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [selectedRequisition, setSelectedRequisition] = useState<Requisition | null>(null);
  const [showReqDropdown, setShowReqDropdown] = useState(false);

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

  const fetchImplementationRequisitions = async () => {
    try {
      const data = await requisitionApi.list();
      setImplementationRequisitions(data.requisitions.filter((r: any) => r.status === 'approved' || r.status === 'awarded'));
    } catch (err) {
      console.error('Failed to fetch requisitions:', err);
    }
  };

  useEffect(() => { fetchProjects(); fetchDepartments(); fetchImplementationRequisitions(); }, []);

  const handleCreateNew = () => { setSelectedProject(null); setSelectedRequisition(null); setIsDialogOpen(true); };
  const handleLinkRequisition = (req: Requisition) => { setSelectedRequisition(req); setSelectedProject(null); setIsDialogOpen(true); setShowReqDropdown(false); };
  const handleEdit = (project: Project) => { setSelectedProject(project); setIsDialogOpen(true); };
  const handleSuccess = () => { setIsDialogOpen(false); setSelectedProject(null); setSelectedRequisition(null); fetchProjects(); };

  const active = projects.filter(p => p.status === 'in_progress').length;
  const completed = projects.filter(p => p.status === 'completed').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-xl font-semibold text-slate-900">Projects</h1>
          {isImplementationOfficer && (
            <div className="flex items-center gap-2">
              {implementationRequisitions.length > 0 && (
                <div className="relative">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowReqDropdown(!showReqDropdown)}
                    onBlur={() => setTimeout(() => setShowReqDropdown(false), 150)}
                  >
                    <Building2 className="h-4 w-4 mr-1.5" />
                    Link Requisition
                    <ChevronDown className="h-3.5 w-3.5 ml-1.5" />
                  </Button>
                  {showReqDropdown && (
                    <div className="absolute right-0 top-full mt-1 w-64 card-surface border border-slate-100 z-20">
                      <p className="text-xs text-slate-400 px-3 py-2 border-b border-slate-100">Approved / Awarded Requisitions</p>
                      {implementationRequisitions.map((req) => (
                        <button
                          key={req.id}
                          onClick={() => handleLinkRequisition(req)}
                          className="w-full text-left px-3 py-2.5 hover:bg-slate-50 text-sm transition-colors"
                        >
                          <span className="font-medium text-slate-800">{req.requisition_number}</span>
                          <span className="block text-xs text-slate-400 truncate mt-0.5">{req.item_description}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <Button size="sm" onClick={handleCreateNew}>
                <Plus className="h-4 w-4 mr-1.5" />
                New Project
              </Button>
            </div>
          )}
        </div>
        <p className="text-sm text-slate-500 mt-0.5">Manage and track your department projects</p>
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
          <div className="rounded-lg bg-amber-50 p-2 shrink-0">
            <Building2 className="h-4 w-4 text-amber-600" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">In Progress</p>
              <p className="text-2xl font-bold text-slate-900">{active}</p>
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
      </div>

      {/* Table */}
      <Card>
        <CardContent className="pt-5">
          <ProjectTable
            projects={projects}
            loading={loading}
            showDepartment={false}
            onEdit={isImplementationOfficer ? handleEdit : undefined}
            onRowClick={(project) => router.push(`/dashboard/user/projects/${project.id}`)}
          />
        </CardContent>
      </Card>

      {/* Create / Edit dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {selectedRequisition
                ? `Create Project from ${selectedRequisition.requisition_number}`
                : selectedProject ? 'Edit Project' : 'Create New Project'}
            </DialogTitle>
            <DialogDescription>
              {selectedRequisition
                ? `Linking to: ${selectedRequisition.item_description}`
                : selectedProject ? 'Update project details' : 'Fill in the project details below'}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <ProjectForm
              departments={departments}
              linkedRequisition={selectedRequisition || undefined}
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
