'use client';

import { useEffect, useState } from 'react';
import { Building2, UserCircle2, ChevronRight } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { staffApi } from '@/lib/api';
import { Staff } from '@/lib/types';
import { PaymentActionsWidget } from '@/components/projects/PaymentActionsWidget';
import { Card, CardContent } from '@/components/ui/Card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { InviteStaffForm } from '@/components/InviteStaffForm';

export default function UserDashboardPage() {
  const { user, isDeptHead, isFinanceController } = useAuth();
  const [myDepartments, setMyDepartments] = useState<Staff[]>([]);
  const [isInviteOpen, setIsInviteOpen] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await staffApi.getMyDepartments();
        setMyDepartments(res.staff);
      } catch (err) {
        console.error('Failed to fetch departments:', err);
      }
    };
    fetchData();
  }, []);

  const headOfDepartment = myDepartments.find(dept => dept.is_head);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold text-slate-900">{greeting}, {user?.full_name?.split(' ')[0]}</h1>
        <p className="text-sm text-slate-500 mt-0.5 capitalize">{user?.role?.replace('_', ' ')} · {myDepartments.length} department{myDepartments.length !== 1 ? 's' : ''}</p>
      </div>

      {/* Payment actions — shown to PM and FC */}
      {(isFinanceController || isDeptHead || user?.role === 'officer') && <PaymentActionsWidget />}

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-4">
        <div className="card-surface p-5 flex items-start gap-3">
          <div className="rounded-lg bg-main/10 p-2 shrink-0">
            <UserCircle2 className="h-4 w-4 text-main" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Your Role</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900 capitalize">{user?.role?.replace('_', ' ')}</p>
          </div>
        </div>
        <div className="card-surface p-5 flex items-start gap-3">
          <div className="rounded-lg bg-slate-50 p-2 shrink-0">
            <Building2 className="h-4 w-4 text-slate-500" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Departments</p>
            <p className="mt-0.5 text-2xl font-bold text-slate-900">{myDepartments.length}</p>
          </div>
        </div>
      </div>

      {/* Department memberships */}
      {myDepartments.length > 0 && (
        <Card>
          <CardContent className="pt-5">
            <h2 className="text-sm font-semibold text-slate-700 mb-3">Your Departments</h2>
            <div className="space-y-2">
              {myDepartments.map((dept) => (
                <div key={dept.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-slate-50 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-main/10 p-1.5 shrink-0">
                      <Building2 className="h-3.5 w-3.5 text-main" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-800">{dept.department_name}</p>
                      <p className="text-xs text-slate-400 mt-0.5 capitalize">{dept.position?.replace('_', ' ') || 'Staff Member'}</p>
                    </div>
                  </div>
                  {dept.is_head && (
                    <span className="inline-flex items-center rounded-full bg-main/10 px-2.5 py-0.5 text-xs font-semibold text-main">
                      Head
                    </span>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Dept head quick actions */}
      {isDeptHead && (
        <Card>
          <CardContent className="pt-5">
            <h2 className="text-sm font-semibold text-slate-700 mb-3">Quick Actions</h2>
            <div className="space-y-2">
              <a
                href="/dashboard/user/department"
                className="flex items-center justify-between p-3 rounded-lg hover:bg-slate-50 transition-colors group"
              >
                <div>
                  <p className="text-sm font-medium text-slate-800">Department Staff</p>
                  <p className="text-xs text-slate-400 mt-0.5">View and manage your department&apos;s staff</p>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-slate-500 transition-colors shrink-0" />
              </a>
              <button
                onClick={() => setIsInviteOpen(true)}
                className="flex items-center justify-between w-full p-3 rounded-lg hover:bg-slate-50 transition-colors group text-left"
              >
                <div>
                  <p className="text-sm font-medium text-slate-800">Invite Staff</p>
                  <p className="text-xs text-slate-400 mt-0.5">Add a new staff member to your department</p>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-slate-500 transition-colors shrink-0" />
              </button>
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={isInviteOpen} onOpenChange={setIsInviteOpen}>
        <DialogContent onClose={() => setIsInviteOpen(false)}>
          <DialogHeader>
            <DialogTitle>Invite New Staff</DialogTitle>
          </DialogHeader>
          {headOfDepartment && (
            <InviteStaffForm
              initialDepartmentId={headOfDepartment.department_id}
              allowedPositions={['officer']}
              onSuccess={() => setIsInviteOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
