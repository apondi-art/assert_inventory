'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { InviteStaffForm } from '@/components/InviteStaffForm';
import { Button } from '@/components/ui/Button';

export default function AdminInviteStaffPage() {
  const router = useRouter();
  const [invited, setInvited] = useState(false);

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
            <Button onClick={() => router.push('/dashboard/admin/staff')}>Back to Staff</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Invite Staff</h1>
        <p className="text-sm text-slate-500 mt-0.5">Send an invitation to add a new staff member</p>
      </div>
      <InviteStaffForm onSuccess={() => setInvited(true)} />
    </div>
  );
}
