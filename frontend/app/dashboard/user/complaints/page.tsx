'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Complaint, ComplaintStatus, ComplaintCategory } from '@/lib/types';
import { complaintApi } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { ComplaintForm } from '@/components/complaints/ComplaintForm';
import { CategoryManagement } from '@/components/complaints/CategoryManagement';
import { useAuth } from '@/contexts/AuthContext';
import {
  AlertCircle,
  Plus,
  Search,
  ChevronRight,
  Loader2,
  User,
  Building2,
  Calendar,
  Settings,
} from 'lucide-react';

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

export default function UserComplaintsPage() {
  const { hasComplaintAccess, isComplaintOfficer } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [categories, setCategories] = useState<ComplaintCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filterStatus, setFilterStatus] = useState<ComplaintStatus | ''>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [showCategoryManagement, setShowCategoryManagement] = useState(false);

  const loadData = async () => {
    setLoadError('');
    try {
      const [complaintsData, categoriesData] = await Promise.all([
        complaintApi.list({}),
        complaintApi.getCategories(),
      ]);
      setComplaints(complaintsData.complaints || []);
      setCategories(categoriesData.categories || []);
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Failed to load complaints. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const loadComplaints = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const filters: any = {};
      if (filterStatus) filters.status = filterStatus;
      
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
  }, [filterStatus]);

  const filteredComplaints = complaints.filter(c => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      return (
        c.complaint_number.toLowerCase().includes(term) ||
        c.description.toLowerCase().includes(term)
      );
    }
    return true;
  });

  if (!hasComplaintAccess) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-slate-500">You do not have permission to view this page. Complaint Officer access required.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Complaints</h1>
          <p className="text-slate-500">View and manage complaints</p>
        </div>
        <div className="flex items-center gap-2">
          {isComplaintOfficer && (
            <>
              <Button variant="outline" onClick={() => setShowCategoryManagement(true)}>
                <Settings className="h-4 w-4 mr-2" />
                Categories
              </Button>
              <Button onClick={() => setShowForm(true)}>
                <Plus className="h-4 w-4 mr-2" />
                New Complaint
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      {loadError && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{loadError}</span>
          <button onClick={loadData} className="text-red-600 underline text-xs hover:text-red-800">Retry</button>
        </div>
      )}

      <div className="flex flex-wrap gap-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search complaints..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-main/50"
          />
        </div>
        
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as ComplaintStatus | '')}
          className="px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-main/50"
        >
          <option value="">All Statuses</option>
          <option value="submitted">Submitted</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {/* List */}
      <div className="space-y-4">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-main" />
          </div>
        ) : filteredComplaints.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-slate-500 bg-white rounded-lg border border-slate-200">
            <AlertCircle className="h-12 w-12 mb-4 text-slate-300" />
            <p>No complaints found</p>
          </div>
        ) : (
          filteredComplaints.map((complaint) => (
            <Link
              key={complaint.id}
              href={`/dashboard/user/complaints/${complaint.id}`}
              className="block bg-white rounded-lg border border-slate-200 p-4 hover:border-main/50 transition-colors overflow-hidden"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0 overflow-hidden">
                  <div className="flex items-center gap-3 mb-2 flex-wrap">
                    <span className="font-bold text-slate-900">{complaint.complaint_number}</span>
                    <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-full ${statusColors[complaint.status].bg} ${statusColors[complaint.status].text} shrink-0`}>
                      {statusLabels[complaint.status]}
                    </span>
                    <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-slate-100 text-slate-700 capitalize shrink-0">
                      {complaint.category_name || 'Uncategorized'}
                    </span>
                  </div>
                  <p className="text-slate-600 mb-2 break-all line-clamp-2">{complaint.description}</p>
                  <div className="flex items-center gap-4 text-sm text-slate-500 flex-wrap">
                    <div className="flex items-center gap-1 shrink-0">
                      <User className="h-4 w-4" />
                      {complaint.citizen_contact?.name}
                    </div>
                    {complaint.department_name && (
                      <div className="flex items-center gap-1 shrink-0">
                        <Building2 className="h-4 w-4" />
                        {complaint.department_name}
                      </div>
                    )}
                    <div className="flex items-center gap-1 shrink-0">
                      <Calendar className="h-4 w-4" />
                      {new Date(complaint.created_at).toLocaleDateString()}
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-slate-400 shrink-0" />
              </div>
            </Link>
          ))
        )}
      </div>

      <ComplaintForm
        isOpen={showForm}
        onClose={() => setShowForm(false)}
        onSuccess={() => {
          setShowForm(false);
          loadComplaints();
        }}
      />

      {showCategoryManagement && (
        <CategoryManagement
          categories={categories}
          onClose={() => setShowCategoryManagement(false)}
          onSuccess={loadData}
        />
      )}
    </div>
  );
}
