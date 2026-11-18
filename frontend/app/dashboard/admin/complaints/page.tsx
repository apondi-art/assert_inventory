'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Complaint, ComplaintStatus, ComplaintCategory, Department, Staff } from '@/lib/types';
import { complaintApi, departmentApi, staffApi } from '@/lib/api';
import { reportUtils } from '@/lib/reportUtils';
import { getErrorMessage } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/DropdownMenu';
import { useAuth } from '@/contexts/AuthContext';
import { CategoryManagement } from '@/components/complaints/CategoryManagement';
import {
  AlertCircle,
  Plus,
  Search,
  ChevronRight,
  Loader2,
  User,
  Building2,
  Calendar,
  Download,
  X,
} from 'lucide-react';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';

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

export default function AdminComplaintsPage() {
  const { isAdmin, isComplaintOfficer } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [categories, setCategories] = useState<ComplaintCategory[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filterStatus, setFilterStatus] = useState<ComplaintStatus | ''>('');
  const [filterCategory, setFilterCategory] = useState<string>('');
  const [filterDepartment, setFilterDepartment] = useState<string>('');
  const [filterOfficer, setFilterOfficer] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);

  // Filter counts
  const [filterCounts, setFilterCounts] = useState<{
    byDepartment: Record<string, number>;
    byCategory: Record<string, number>;
    byStatus: Record<string, number>;
  }>({
    byDepartment: {},
    byCategory: {},
    byStatus: {},
  });

  const loadData = async () => {
    setLoadError('');
    try {
      const [cats, depts, staffData, counts] = await Promise.all([
        complaintApi.getCategories(),
        departmentApi.list(),
        staffApi.list(),
        complaintApi.getFilterCounts(),
      ]);
      setCategories(cats.categories);
      setDepartments(depts.departments);
      setStaff(staffData.staff);

      setFilterCounts({
        byDepartment: counts.byDepartment.reduce((acc, curr) => ({
          ...acc,
          [curr.department_id]: parseInt(curr.count as unknown as string)
        }), {}),
        byCategory: counts.byCategory.reduce((acc, curr) => ({
          ...acc,
          [curr.category_id]: parseInt(curr.count as unknown as string)
        }), {}),
        byStatus: counts.byStatus.reduce((acc, curr) => ({
          ...acc,
          [curr.status]: parseInt(curr.count as unknown as string)
        }), {}),
      });
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Failed to load complaint data. Please try again.'));
    }
  };

  const loadComplaints = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const filters: any = {};
      if (filterStatus) filters.status = filterStatus;
      if (filterCategory) filters.category_id = filterCategory;
      if (filterDepartment) filters.department_id = filterDepartment;
      if (filterOfficer) filters.complaint_officer_id = filterOfficer;

      const data = await complaintApi.list(filters);
      setComplaints(data.complaints);
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Failed to load complaints. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    loadComplaints();
  }, [filterStatus, filterCategory, filterDepartment, filterOfficer]);

  const filteredComplaints = complaints.filter(c => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      return (
        c.complaint_number.toLowerCase().includes(term) ||
        c.description.toLowerCase().includes(term) ||
        c.citizen_contact?.name?.toLowerCase().includes(term)
      );
    }
    return true;
  });

  const clearAllFilters = () => {
    setFilterStatus('');
    setFilterCategory('');
    setFilterDepartment('');
    setFilterOfficer('');
    setSearchTerm('');
  };

  const hasActiveFilters = filterStatus || filterCategory || filterDepartment || filterOfficer || searchTerm;

  if (!isAdmin && !isComplaintOfficer) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-slate-500">You do not have permission to view this page.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Error Banner */}
      {loadError && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{loadError}</span>
          <button onClick={() => { loadData(); loadComplaints(); }} className="text-red-600 underline text-xs hover:text-red-800">Retry</button>
          <button onClick={() => setLoadError('')} className="text-red-400 hover:text-red-600">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Complaints</h1>
          <p className="text-slate-500">Manage citizen complaints</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Export Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="flex items-center gap-2">
                <Download className="h-4 w-4" />
                Export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => reportUtils.previewComplaints()}>
                <Download className="h-4 w-4 text-red-500" />
                Preview PDF
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => reportUtils.downloadComplaints('excel', { status: filterStatus || undefined, category_id: filterCategory || undefined, department_id: filterDepartment || undefined, complaint_officer_id: filterOfficer || undefined })}>
                <Download className="h-4 w-4 text-green-600" />
                Excel
                {hasActiveFilters && <span className="text-xs text-slate-400 ml-auto">(filtered)</span>}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => reportUtils.downloadComplaints('csv', { status: filterStatus || undefined, category_id: filterCategory || undefined, department_id: filterDepartment || undefined, complaint_officer_id: filterOfficer || undefined })}>
                <Download className="h-4 w-4 text-blue-600" />
                CSV
                {hasActiveFilters && <span className="text-xs text-slate-400 ml-auto">(filtered)</span>}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button onClick={() => setShowForm(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Manage Categories
          </Button>
        </div>
      </div>

      {/* Show category management for admin instead of create form */}
      {showForm && (
        <CategoryManagement
          categories={categories}
          onClose={() => setShowForm(false)}
          onSuccess={loadData}
        />
      )}

      {/* Professional Filter Bar */}
      <div className="bg-white rounded-lg border border-slate-200 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:flex-row lg:gap-4">
          {/* Search */}
          <div className="sm:col-span-2 lg:flex-1 lg:min-w-0">
            <label className="text-xs font-medium text-slate-500 mb-1.5 block">Search</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search complaints..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-main/50 focus:border-main text-sm h-9"
              />
            </div>
          </div>

          {/* Status Dropdown */}
          <div className="lg:w-auto lg:min-w-[180px]">
            <label className="text-xs font-medium text-slate-500 mb-1.5 block">Status</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as ComplaintStatus | '')}
              className="select-field"
            >
              <option value="">All Statuses ({complaints.length})</option>
              {(['submitted', 'resolved', 'closed'] as ComplaintStatus[]).map(status => (
                <option key={status} value={status}>
                  {statusLabels[status]} ({filterCounts.byStatus[status] || 0})
                </option>
              ))}
            </select>
          </div>

          {/* Department Dropdown */}
          <div className="lg:w-auto lg:min-w-[200px]">
            <label className="text-xs font-medium text-slate-500 mb-1.5 block">Department</label>
            <select
              value={filterDepartment}
              onChange={(e) => setFilterDepartment(e.target.value)}
              className="select-field"
            >
              <option value="">All Departments ({complaints.length})</option>
              {departments.map(dept => (
                <option key={dept.id} value={dept.id}>
                  {dept.name} ({filterCounts.byDepartment[dept.id] || 0})
                </option>
              ))}
            </select>
          </div>

          {/* Category Dropdown */}
          <div className="lg:w-auto lg:min-w-[200px]">
            <label className="text-xs font-medium text-slate-500 mb-1.5 block">Category</label>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="select-field"
            >
              <option value="">All Categories ({complaints.length})</option>
              {categories.map(cat => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({filterCounts.byCategory[cat.id] || 0})
                </option>
              ))}
            </select>
          </div>

          {/* Officer Dropdown */}
          {staff.filter(s => s.roles?.includes('COMPLAINT_OFFICER')).length > 0 && (
            <div className="lg:w-auto lg:min-w-[200px]">
              <label className="text-xs font-medium text-slate-500 mb-1.5 block">Complaint Officer</label>
              <select
                value={filterOfficer}
                onChange={(e) => setFilterOfficer(e.target.value)}
                className="select-field"
              >
                <option value="">All Officers</option>
                {staff
                  .filter(s => s.roles?.includes('COMPLAINT_OFFICER'))
                  .map(s => (
                    <option key={s.id} value={s.id}>{s.full_name}</option>
                  ))}
              </select>
            </div>
          )}

          {/* Clear Button */}
          {hasActiveFilters && (
            <div className="sm:col-span-2 lg:col-span-1 flex lg:items-end lg:pb-0">
              <Button
                variant="outline"
                size="sm"
                onClick={clearAllFilters}
                className="mt-auto h-9 px-4 text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900"
              >
                <X className="h-4 w-4 mr-1.5" />
                Clear All
              </Button>
            </div>
          )}
        </div>

        {/* Results Count & Active Filters */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-slate-600">
              Showing <span className="font-semibold text-slate-900">{filteredComplaints.length}</span> of{' '}
              <span className="font-semibold text-slate-900">{complaints.length}</span> complaints
            </p>
            {hasActiveFilters && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">Active filters:</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {filterStatus && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-main/10 text-main text-xs font-medium rounded-full">
                      {statusLabels[filterStatus]}
                      <button onClick={() => setFilterStatus('')} className="hover:text-main/70">
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  )}
                  {filterDepartment && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-600 text-xs font-medium rounded-full">
                      {departments.find(d => d.id === filterDepartment)?.name}
                      <button onClick={() => setFilterDepartment('')} className="hover:text-blue-400">
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  )}
                  {filterCategory && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-600 text-xs font-medium rounded-full">
                      {categories.find(c => c.id === filterCategory)?.name}
                      <button onClick={() => setFilterCategory('')} className="hover:text-amber-400">
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  )}
                  {filterOfficer && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-50 text-purple-600 text-xs font-medium rounded-full">
                      {staff.find(s => s.id === filterOfficer)?.full_name}
                      <button onClick={() => setFilterOfficer('')} className="hover:text-purple-400">
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Complaints Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-main" />
          </div>
        ) : filteredComplaints.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-slate-500 p-8">
            <AlertCircle className="h-12 w-12 mb-4 text-slate-300" />
            <p>No complaints found</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Complaint #</TableHead>
                <TableHead>Citizen</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Complaint Officer</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredComplaints.map((complaint) => (
                <TableRow key={complaint.id}>
                  <TableCell className="whitespace-nowrap">
                    <span className="font-medium text-slate-900">{complaint.complaint_number}</span>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-slate-400 shrink-0" />
                      <span className="text-slate-900">{complaint.citizen_contact?.name}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{complaint.citizen_contact?.phone}</div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className="capitalize text-slate-900">{complaint.category_name || '-'}</span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-slate-400 shrink-0" />
                      <span className="text-slate-900">{complaint.department_name || '-'}</span>
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {complaint.complaint_officer_name ? (
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-green-500 shrink-0" />
                        <span className="text-slate-900">{complaint.complaint_officer_name}</span>
                      </div>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-full ${statusColors[complaint.status].bg} ${statusColors[complaint.status].text}`}>
                      {statusLabels[complaint.status]}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="flex items-center gap-2 text-slate-500">
                      <Calendar className="h-4 w-4 shrink-0" />
                      {new Date(complaint.created_at).toLocaleDateString()}
                    </div>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Link
                      href={`/dashboard/admin/complaints/${complaint.id}`}
                      className="inline-flex items-center text-sm text-main hover:underline"
                    >
                      View <ChevronRight className="h-4 w-4" />
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

    </div>
  );
}
