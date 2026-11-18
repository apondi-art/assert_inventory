'use client';

import { useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { InviteStaffForm } from '@/components/InviteStaffForm';
import { useAuth } from '@/contexts/AuthContext';
import { staffApi } from '@/lib/api';
import { Staff } from '@/lib/types';
import { Button } from '@/components/ui/Button';

export default function UserInviteStaffPage() {
  const router = useRouter();
  const { isDeptHead } = useAuth();
  const [localError, setLocalError] = useState<string | null>(null);
  const [myDepartments, setMyDepartments] = useState<Staff[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [invited, setInvited] = useState(false);

  useEffect(() => {
    const fetchDepartments = async () => {
      try {
        const res = await staffApi.getMyDepartments();
        setMyDepartments(res.staff);
      } catch (err) {
        console.error('Failed to fetch departments:', err);
        setLocalError('Failed to load your department information');
      } finally {
        setIsLoading(false);
      }
    };
    fetchDepartments();
  }, []);

  const headOfDepartment = myDepartments.find(dept => dept.is_head);

  if (!isDeptHead) {
    return (
      <div className="container mx-auto p-4 text-red-500">
        Error: You must be a department head to access this page.
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-main" />
      </div>
    );
  }

  if (!headOfDepartment) {
    return (
      <div className="container mx-auto p-4 text-red-500">
        Error: You are not assigned as a department head to any department.
      </div>
    );
  }

  if (invited) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Invite Staff</h1>
        </div>
        <div className="max-w-lg rounded-xl border border-emerald-100 bg-emerald-50 p-8 text-center space-y-4">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
          <div>
            <p className="text-base font-semibold text-slate-900">Invitation sent successfully</p>
            <p className="text-sm text-slate-500 mt-1">The staff member will receive an email with a registration link.</p>
          </div>
          <div className="flex justify-center gap-3 pt-2">
            <Button variant="outline" onClick={() => setInvited(false)}>Invite another</Button>
            <Button onClick={() => router.push('/dashboard/user/department')}>Back to Department</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Invite Staff to Your Department</h1>
        <p className="text-sm text-slate-500 mt-0.5">Send an invitation to add a new staff member</p>
      </div>
      {localError && <p className="text-red-500 text-sm">{localError}</p>}
      <InviteStaffForm
        initialDepartmentId={headOfDepartment.department_id}
        allowedPositions={['officer']}
        onSuccess={() => setInvited(true)}
        onFail={setLocalError}
      />
    </div>
  );
}
