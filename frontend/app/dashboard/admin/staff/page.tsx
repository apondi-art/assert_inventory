'use client';

import { useEffect, useState } from 'react';
import { Loader2, UserPlus, Trash2, Mail, Pencil, Users, ToggleRight, ToggleLeft, ArrowRightLeft } from 'lucide-react';
import { staffApi, departmentApi } from '@/lib/api';
import { Staff, Department, StaffRole, Invitation, STAFF_ROLES } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { Card, CardContent } from '@/components/ui/Card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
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

export default function StaffManagementPage() {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [cancelInviteId, setCancelInviteId] = useState<string | null>(null);
  const [cancelInviteError, setCancelInviteError] = useState<string | null>(null);
  const [cancellingInvite, setCancellingInvite] = useState(false);

  const [editingMember, setEditingMember] = useState<Staff | null>(null);
  const [editRoles, setEditRoles] = useState<StaffRole[]>([]);
  const [editIsHead, setEditIsHead] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editError, setEditError] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [selectedDepartmentId, setSelectedDepartmentId] = useState('');
  const [availableRoles, setAvailableRoles] = useState<StaffRole[]>([]);

  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('active');

  const [transferMember, setTransferMember] = useState<Staff | null>(null);
  const [transferTargetDept, setTransferTargetDept] = useState<string>('');
  const [transferRoles, setTransferRoles] = useState<StaffRole[]>([]);
  const [isTransferDialogOpen, setIsTransferDialogOpen] = useState(false);
  const [transferError, setTransferError] = useState('');
  const [transferSubmitting, setTransferSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    email: '',
    department_id: '',
    position: 'officer',
    roles: [] as StaffRole[],
  });

  const fetchData = async () => {
    try {
      const [staffRes, deptRes, invitationsRes] = await Promise.all([
        staffApi.list(),
        departmentApi.list(),
        staffApi.getInvitations(),
      ]);
      setStaff(staffRes.staff);
      setDepartments(deptRes.departments);
      setInvitations(invitationsRes.invitations);
    } catch (err) {
      console.error('Failed to fetch data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  useEffect(() => {
    if (selectedDepartmentId) {
      const dept = departments.find(d => d.id === selectedDepartmentId);
      setAvailableRoles(dept?.available_roles ?? STAFF_ROLES);
    } else {
      setAvailableRoles(STAFF_ROLES);
    }
  }, [selectedDepartmentId, departments]);

  const handleDepartmentChange = (deptId: string) => {
    setSelectedDepartmentId(deptId);
    setFormData(prev => ({ ...prev, department_id: deptId, roles: [] }));
    if (deptId) {
      const dept = departments.find(d => d.id === deptId);
      setAvailableRoles(dept?.available_roles ?? STAFF_ROLES);
    } else {
      setAvailableRoles(STAFF_ROLES);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');
    setSuccess('');
    try {
      const isAdmin = formData.position === 'admin';

      // Build final roles list - OFFICER is always included automatically
      let finalRoles: StaffRole[] = [];
      if (!isAdmin) {
        finalRoles = [...formData.roles];
      }

      await staffApi.invite({
        email: formData.email,
        department_id: isAdmin ? undefined : formData.department_id || undefined,
        position: formData.position,
        roles: finalRoles,
      });
      setFormData({ email: '', department_id: '', position: 'officer', roles: [] });
      setSelectedDepartmentId('');
      setAvailableRoles([]);
      setIsDialogOpen(false);
      setSuccess('Invitation sent successfully!');
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      const error = err as { response?: { data?: { error?: string } } };
      setError(error.response?.data?.error || 'Failed to send invitation');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditOpen = (member: Staff) => {
    setEditingMember(member);
    setEditRoles(member.roles ?? []);
    setEditIsHead(member.is_head);
    setEditError('');
    setIsEditDialogOpen(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setEditSubmitting(true);
    setEditError('');
    try {
      await staffApi.update(editingMember.id, { roles: editRoles, is_head: editIsHead });
      setIsEditDialogOpen(false);
      fetchData();
    } catch (err) {
      const error = err as { response?: { data?: { error?: string } } };
      setEditError(error.response?.data?.error || 'Failed to update permissions');
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleCancelInvitation = async () => {
    if (!cancelInviteId) return;
    setCancellingInvite(true);
    setCancelInviteError(null);
    try {
      await staffApi.cancelInvitation(cancelInviteId);
      setCancelInviteId(null);
      fetchData();
    } catch (err) {
      const error = err as { response?: { data?: { error?: string } } };
      setCancelInviteError(error.response?.data?.error || 'Failed to cancel invitation');
    } finally {
      setCancellingInvite(false);
    }
  };

  const handleToggleActive = async (member: Staff) => {
    try {
      const newStatus = !(member.is_active ?? true);
      await staffApi.toggleActive(member.user_id, newStatus);
      fetchData();
    } catch (err) {
      console.error('Failed to toggle user status:', err);
    }
  };

  const handleTransferOpen = (member: Staff) => {
    setTransferMember(member);
    setTransferTargetDept('');
    setTransferRoles([]);
    setTransferError('');
    setIsTransferDialogOpen(true);
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferMember) return;
    if (!transferTargetDept) { setTransferError('Please select a target department.'); return; }
    
    setTransferSubmitting(true);
    setTransferError('');
    try {
      const roles = [...new Set(['OFFICER', ...transferRoles])];
      await staffApi.transfer(transferMember.user_id, transferTargetDept, roles as StaffRole[]);
      setIsTransferDialogOpen(false);
      setTransferMember(null);
      fetchData();
    } catch (err) {
      const error = err as { response?: { data?: { error?: string } } };
      setTransferError(error.response?.data?.error || 'Failed to transfer staff member');
    } finally {
      setTransferSubmitting(false);
    }
  };

  // Filter out admins from staff list (admins can't be transferred)
  const nonAdminStaff = staff.filter(member => member.user_role !== 'admin');
  
  const filteredStaff = nonAdminStaff.filter(member => {
    if (activeFilter === 'active') return member.is_active !== false;
    if (activeFilter === 'inactive') return member.is_active === false;
    return true;
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-main" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {success && (
        <div className="p-3 text-sm text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg">
          {success}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Staff Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">Manage staff members and send invitations</p>
        </div>
        <Button size="sm" onClick={() => setIsDialogOpen(true)}>
          <UserPlus className="mr-1.5 h-4 w-4" />
          Invite Staff
        </Button>
      </div>

      {/* KPI summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="card-surface p-5 flex items-center gap-3">
          <div className="rounded-lg bg-main/10 p-2 shrink-0">
            <Users className="h-4 w-4 text-main" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">Total Staff</p>
              <p className="text-2xl font-bold text-slate-900">{nonAdminStaff.length}</p>
            </div>
          </div>
        </div>
        <div className="card-surface p-5 flex items-center gap-3">
          <div className="rounded-lg bg-amber-50 p-2 shrink-0">
            <Mail className="h-4 w-4 text-amber-600" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">Pending Invitations</p>
              <p className="text-2xl font-bold text-slate-900">{invitations.length}</p>
            </div>
          </div>
        </div>
        <div className="card-surface p-5 flex items-center gap-3">
          <div className="rounded-lg bg-slate-50 p-2 shrink-0">
            <UserPlus className="h-4 w-4 text-slate-500" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">Departments</p>
              <p className="text-2xl font-bold text-slate-900">{departments.length}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setActiveFilter('active')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeFilter === 'active'
              ? 'bg-main text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          Active ({nonAdminStaff.filter(s => s.is_active !== false).length})
        </button>
        <button
          onClick={() => setActiveFilter('inactive')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeFilter === 'inactive'
              ? 'bg-amber-600 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          Inactive ({nonAdminStaff.filter(s => s.is_active === false).length})
        </button>
        <button
          onClick={() => setActiveFilter('all')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeFilter === 'all'
              ? 'bg-slate-800 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          All ({nonAdminStaff.length})
        </button>
      </div>

      {/* Staff table */}
      {filteredStaff.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <UserPlus className="h-10 w-10 text-slate-300 mb-3" />
            <p className="text-sm font-medium text-slate-600">No staff members found</p>
            <p className="text-xs text-slate-400 mt-1">
              {activeFilter === 'inactive' 
                ? 'No inactive users. Use the toggle to deactivate staff.' 
                : activeFilter === 'active' 
                  ? 'No active staff members. Invite staff to get started.'
                  : 'No staff members yet'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-5">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Name</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Position</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredStaff.map((member) => (
                  <TableRow key={member.id} className={member.is_active === false ? 'opacity-60' : ''}>
                    <TableCell>
                      <p className="font-medium text-slate-800 whitespace-nowrap">{member.full_name}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{member.email}</p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="text-slate-600">{member.department_name || '—'}</span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="capitalize text-slate-700">{member.user_role?.replace('_', ' ')}</span>
                      {member.is_head && (
                        <span className="ml-2 inline-flex items-center rounded-full bg-main/10 px-2 py-0.5 text-xs font-medium text-main">Head</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="text-slate-600 capitalize">{member.position?.replace('_', ' ') || '—'}</span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {member.is_active !== false ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold bg-emerald-50 text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold bg-slate-100 text-slate-500">
                          <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />Inactive
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <MobileActionMenu
                        actions={[
                          {
                            key: 'edit',
                            icon: <Pencil className="h-4 w-4" />,
                            label: 'Edit Permissions',
                            onClick: () => handleEditOpen(member),
                            variant: 'default',
                          },
                          {
                            key: 'toggle',
                            icon: member.is_active !== false ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />,
                            label: member.is_active !== false ? 'Deactivate' : 'Activate',
                            onClick: () => handleToggleActive(member),
                            variant: member.is_active !== false ? 'success' : 'warning',
                          },
                          {
                            key: 'transfer',
                            icon: <ArrowRightLeft className="h-4 w-4" />,
                            label: 'Transfer Department',
                            onClick: () => handleTransferOpen(member),
                            variant: 'primary',
                          },
                        ]}
                        className="opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Pending invitations */}
      {invitations.length > 0 && (
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center gap-2 mb-4">
              <Mail className="h-4 w-4 text-slate-400" />
              <h2 className="text-sm font-semibold text-slate-700">Pending Invitations</h2>
            </div>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Email</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Position</TableHead>
                  <TableHead>Expires</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invitations.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="whitespace-nowrap"><span className="text-slate-700">{inv.email}</span></TableCell>
                    <TableCell className="whitespace-nowrap"><span className="text-slate-600">{inv.department_name ?? <span className="text-slate-400 italic">Admin (no dept)</span>}</span></TableCell>
                    <TableCell className="whitespace-nowrap"><span className="capitalize text-slate-600">{inv.position.replace('_', ' ')}</span></TableCell>
                    <TableCell className="whitespace-nowrap"><span className="text-xs text-slate-400">{new Date(inv.expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })}</span></TableCell>
                    <TableCell className="text-right">
                      <MobileActionMenu
                        actions={[
                          {
                            key: 'cancel',
                            icon: <Trash2 className="h-4 w-4" />,
                            label: 'Cancel Invitation',
                            onClick: () => { setCancelInviteId(inv.id); setCancelInviteError(null); },
                            variant: 'danger',
                          },
                        ]}
                        className="opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Edit permissions dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent onClose={() => setIsEditDialogOpen(false)}>
          <form onSubmit={handleEditSubmit}>
            <DialogHeader>
              <DialogTitle>Edit Permissions</DialogTitle>
              <DialogDescription>Update roles and head status for {editingMember?.full_name}.</DialogDescription>
            </DialogHeader>
            {editError && <div className="p-3 text-sm text-red-600 bg-red-50 rounded-lg mt-3">{editError}</div>}
            <div className="space-y-4 mt-4">
              {(() => {
                const dept = departments.find(d => d.id === editingMember?.department_id);
                const roles = (dept?.available_roles ?? []).filter((r: StaffRole) => r !== 'OFFICER');
                return roles.length > 0 ? (
                  <div className="space-y-2">
                    <Label>Roles</Label>
                    <p className="text-xs text-slate-400">OFFICER is assigned by default. Select additional roles only if needed.</p>
                    <div className="grid grid-cols-2 gap-2 mt-1">
                      {roles.map((role) => (
                        <label key={role} className="flex items-center gap-2 cursor-pointer text-sm text-slate-700">
                          <input
                            type="checkbox"
                            checked={editRoles.includes(role)}
                            onChange={(e) => setEditRoles(prev => e.target.checked ? [...prev, role] : prev.filter(r => r !== role))}
                            className="rounded border-slate-300"
                          />
                          {role}
                        </label>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No additional roles configured for this department.</p>
                );
              })()}
              <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={editIsHead}
                  onChange={(e) => setEditIsHead(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Department Head
              </label>
            </div>
            <DialogFooter className="mt-5">
              <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={editSubmitting}>
                {editSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Transfer dialog */}
      <Dialog open={isTransferDialogOpen} onOpenChange={setIsTransferDialogOpen}>
        <DialogContent onClose={() => setIsTransferDialogOpen(false)}>
          <form onSubmit={handleTransferSubmit}>
            <DialogHeader>
              <DialogTitle>Transfer Staff Member</DialogTitle>
              <DialogDescription>
                Move {transferMember?.full_name} to a different department.
              </DialogDescription>
            </DialogHeader>
            {transferError && <div className="p-3 text-sm text-red-600 bg-red-50 rounded-lg mt-3">{transferError}</div>}
            <div className="space-y-4 mt-4">
              <div>
                <Label>Current Department</Label>
                <p className="text-sm text-slate-600">{transferMember?.department_name || 'No department'}</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="transfer_target_dept">Target Department</Label>
                <select
                  id="transfer_target_dept"
                  className="select-field"
                  value={transferTargetDept}
                  onChange={(e) => {
                    setTransferTargetDept(e.target.value);
                    // Reset roles when department changes
setTransferRoles([]);
                  }}
                  required
                >
                  <option value="">Select department...</option>
                  {departments
                    .filter(d => d.id !== transferMember?.department_id)
                    .map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                </select>
              </div>
              {transferTargetDept && (
                <div className="space-y-2">
                  <Label>New Roles <span className="text-xs font-normal text-slate-400">(optional)</span></Label>
                  <p className="text-xs text-slate-400">OFFICER is assigned by default. Select additional roles as needed.</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(departments.find(d => d.id === transferTargetDept)?.available_roles ?? STAFF_ROLES)
                      .filter(role => role !== 'OFFICER')
                      .map((role) => (
                        <label key={role} className="flex items-center gap-2 cursor-pointer text-sm text-slate-700">
                          <input
                            type="checkbox"
                            checked={transferRoles.includes(role)}
                            onChange={(e) => setTransferRoles(prev => 
                              e.target.checked 
                                ? [...prev, role] 
                                : prev.filter(r => r !== role)
                            )}
                            className="rounded border-slate-300"
                          />
                          {role}
                        </label>
                      ))}
                  </div>
                </div>
              )}
            </div>
            <DialogFooter className="mt-5">
              <Button type="button" variant="outline" onClick={() => setIsTransferDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={transferSubmitting || !transferTargetDept}>
                {transferSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Transfer User
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Invite dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent onClose={() => setIsDialogOpen(false)}>
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>Invite Staff Member</DialogTitle>
              <DialogDescription>Send an invitation email to add a new staff member.</DialogDescription>
            </DialogHeader>
            {error && <div className="p-3 text-sm text-red-600 bg-red-50 rounded-lg mt-3">{error}</div>}
            <div className="space-y-4 mt-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email Address</Label>
                <Input id="email" type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="position">Position</Label>
                <select
                  id="position"
                  className="select-field"
                  value={formData.position}
                  onChange={(e) => setFormData({ ...formData, position: e.target.value, department_id: '', roles: [] })}
                  required
                >
                  <option value="officer">Officer</option>
                  <option value="dept_head">Department Head</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              {formData.position !== 'admin' && (
                <div className="space-y-1.5">
                  <Label htmlFor="department_id">Department <span className="text-slate-400 font-normal text-xs">(optional)</span></Label>
                  <select
                    id="department_id"
                    className="select-field"
                    value={formData.department_id}
                    onChange={(e) => handleDepartmentChange(e.target.value)}
                  >
                    <option value="">No department (role-only)</option>
                    {departments.map((dept) => (
                      <option key={dept.id} value={dept.id}>{dept.name}</option>
                    ))}
                  </select>
                </div>
              )}
              {formData.position !== 'admin' && (
                <div className="space-y-2">
                  <Label>Roles</Label>
                  {!formData.department_id && (
                    <p className="text-xs text-slate-400">No department selected — showing all roles</p>
                  )}
                  <p className="text-xs text-slate-400">
                    {formData.position === 'dept_head' 
                      ? 'Department Head automatically includes all roles'
                      : 'OFFICER is assigned by default. Select additional roles only if needed.'
                    }
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {availableRoles
                      .filter(role => role !== 'OFFICER')
                      .map((role) => (
                        <label key={role} className="flex items-center gap-2 cursor-pointer text-sm text-slate-700">
                          <input
                            type="checkbox"
                            checked={formData.roles.includes(role)}
                            onChange={(e) => setFormData(prev => ({ ...prev, roles: e.target.checked ? [...prev.roles, role] : prev.roles.filter(r => r !== role) }))}
                            className="rounded border-slate-300"
                          />
                          {role}
                        </label>
                      ))}
                  </div>
                  
                </div>
              )}
            </div>
            <DialogFooter className="mt-5">
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                Send Invitation
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!cancelInviteId}
        onOpenChange={(open) => { if (!open) { setCancelInviteId(null); setCancelInviteError(null); } }}
        title="Cancel Invitation"
        description="Are you sure you want to cancel this invitation? The invite link will be invalidated."
        confirmLabel="Cancel Invitation"
        variant="destructive"
        onConfirm={handleCancelInvitation}
        loading={cancellingInvite}
        error={cancelInviteError}
      />
    </div>
  );
}
