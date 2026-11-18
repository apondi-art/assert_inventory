'use client';

import { useEffect, useState } from 'react';
import { Plus, Edit, Trash2, Loader2, Building2, Users } from 'lucide-react';
import { departmentApi, staffApi } from '@/lib/api';
import { Department, Staff, STAFF_ROLES, StaffRole } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { MobileActionMenu } from '@/components/ui/MobileActionMenu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/Dialog';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

export default function DepartmentsPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState<Department | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    head_user_id: '',
    available_roles: [] as StaffRole[],
  });

  const fetchData = async () => {
    try {
      const [deptRes, staffRes] = await Promise.all([
        departmentApi.list(),
        staffApi.list(),
      ]);
      setDepartments(deptRes.departments);
      setStaff(staffRes.staff);
    } catch (err) {
      console.error('Failed to fetch data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const handleOpenDialog = (department?: Department) => {
    const parseRoles = (roles: any): StaffRole[] => {
      if (!roles) return [];
      if (Array.isArray(roles)) return roles;
      try {
        return JSON.parse(roles);
      } catch {
        return [];
      }
    };

    if (department) {
      setEditingDepartment(department);
      setFormData({ 
        name: department.name, 
        description: department.description || '', 
        head_user_id: department.head_user_id || '', 
        available_roles: parseRoles(department.available_roles) 
      });
    } else {
      setEditingDepartment(null);
      setFormData({ name: '', description: '', head_user_id: '', available_roles: [] });
    }
    setError('');
    setIsDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');
    try {
      if (editingDepartment) {
        await departmentApi.update(editingDepartment.id, { 
          name: formData.name, 
          description: formData.description, 
          head_user_id: formData.head_user_id || undefined,
          available_roles: formData.available_roles 
        });
      } else {
        await departmentApi.create({ 
          name: formData.name, 
          description: formData.description, 
          head_user_id: formData.head_user_id || undefined,
          available_roles: formData.available_roles 
        });
      }
      setIsDialogOpen(false);
      fetchData();
    } catch (err) {
      const error = err as { response?: { data?: { error?: string } } };
      setError(error.response?.data?.error || 'Failed to save department');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await departmentApi.delete(deleteId);
      setDeleteId(null);
      fetchData();
    } catch (err) {
      const error = err as { response?: { data?: { error?: string } } };
      setDeleteError(error.response?.data?.error || 'Failed to delete department');
    } finally {
      setDeleting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-main" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Departments</h1>
          <p className="text-sm text-slate-500 mt-0.5">Manage your organisation&apos;s departments</p>
        </div>
        <Button size="sm" className="self-start sm:self-auto" onClick={() => handleOpenDialog()}>
          <Plus className="mr-1.5 h-4 w-4" />
          Add Department
        </Button>
      </div>

      {/* Department cards */}
      {departments.length === 0 ? (
        <div className="card-surface flex flex-col items-center justify-center py-16 text-center">
          <Building2 className="h-10 w-10 text-slate-300 mb-3" />
          <p className="text-sm font-medium text-slate-600">No departments yet</p>
          <p className="text-xs text-slate-400 mt-1">Create your first department to get started</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {departments.map((dept) => (
            <div key={dept.id} className="card-surface p-5 group relative">
              {/* Action buttons — always visible on mobile, hover-reveal on desktop */}
              <div className="absolute top-4 right-4 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                <MobileActionMenu
                  actions={[
                    {
                      key: 'edit',
                      icon: <Edit className="h-3.5 w-3.5" />,
                      label: 'Edit',
                      onClick: () => handleOpenDialog(dept),
                      variant: 'default',
                    },
                    {
                      key: 'delete',
                      icon: <Trash2 className="h-3.5 w-3.5" />,
                      label: 'Delete',
                      onClick: () => { setDeleteId(dept.id); setDeleteError(null); },
                      variant: 'danger',
                    },
                  ]}
                />
              </div>

              <div className="flex items-start gap-3 pr-16">
                <div className="rounded-lg bg-main/10 p-2 shrink-0 mt-0.5">
                  <Building2 className="h-4 w-4 text-main" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 truncate">{dept.name}</p>
                  {dept.description && (
                    <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{dept.description}</p>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span className="flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" />
                  {dept.staff_count || 0} staff
                </span>
                <span className="truncate max-w-[140px] text-right">{dept.head_name || 'No head assigned'}</span>
              </div>

              {dept.available_roles && dept.available_roles.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {dept.available_roles.slice(0, 3).map(role => (
                    <span key={role} className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600 capitalize">
                      {role.replace(/_/g, ' ')}
                    </span>
                  ))}
                  {dept.available_roles.length > 3 && (
                    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-400">
                      +{dept.available_roles.length - 3}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create / edit dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent onClose={() => setIsDialogOpen(false)}>
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingDepartment ? 'Edit Department' : 'Add Department'}</DialogTitle>
              <DialogDescription>
                {editingDepartment ? 'Update the department details below.' : 'Enter the department details below.'}
              </DialogDescription>
            </DialogHeader>
            {error && <div className="p-3 text-sm text-red-600 bg-red-50 rounded-lg mt-3">{error}</div>}
            <div className="space-y-4 mt-4">
              <div className="space-y-1.5">
                <Label htmlFor="name">Department Name</Label>
                <Input id="name" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="description">Description</Label>
                <Input id="description" value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="head_user_id">Department Head</Label>
                <select
                  id="head_user_id"
                  className="select-field"
                  value={formData.head_user_id}
                  onChange={(e) => setFormData({ ...formData, head_user_id: e.target.value })}
                >
                  <option value="">Select department head</option>
                  {staff.filter(s => s.is_head || s.user_role === 'dept_head').map(s => (
                    <option key={s.id} value={s.user_id}>{s.full_name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>Available Roles</Label>
                <p className="text-xs text-slate-500">Select at least one role for this department</p>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  {STAFF_ROLES.filter(role => role !== 'OFFICER').map((role) => (
                      <label key={role} className="flex items-center gap-2 cursor-pointer text-sm text-slate-700">
                        <input
                          type="checkbox"
                          checked={formData.available_roles.includes(role)}
                          onChange={(e) => {
                            setFormData({ ...formData, available_roles: e.target.checked ? [...formData.available_roles, role] : formData.available_roles.filter(r => r !== role) });
                          }}
                          className="rounded border-slate-300"
                        />
                        {role}
                      </label>
                    ))}
                </div>
                {formData.available_roles.length === 0 && (
                  <p className="text-xs text-red-500">Please select at least one role</p>
                )}
              </div>
            </div>
            <DialogFooter className="mt-5">
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isSubmitting || formData.available_roles.length === 0}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingDepartment ? 'Update' : 'Create'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(open) => { if (!open) { setDeleteId(null); setDeleteError(null); } }}
        title="Delete Department"
        description="Are you sure you want to delete this department? This cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={handleDelete}
        loading={deleting}
        error={deleteError}
      />
    </div>
  );
}
