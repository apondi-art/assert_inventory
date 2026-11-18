'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { paymentApi } from '@/lib/api';
import { ProjectPayment, PaymentStatus } from '@/lib/types';
import { CreditCard, ChevronRight, Loader2 } from 'lucide-react';

type ActionPayment = ProjectPayment & { project_title: string; project_number: string };

const ACTION_LABEL: Partial<Record<PaymentStatus, string>> = {
  pending: 'Awaiting your confirmation',
  confirmed: 'Awaiting admin approval',
  approved: 'Ready for payment request',
  awaiting_payment: 'Awaiting final mark as paid',
};

const STATUS_COLORS: Partial<Record<PaymentStatus, string>> = {
  pending: 'bg-yellow-100 text-yellow-800',
  confirmed: 'bg-blue-100 text-blue-800',
  approved: 'bg-indigo-100 text-indigo-800',
  awaiting_payment: 'bg-purple-100 text-purple-800',
};

export function PaymentActionsWidget({ isAdmin }: { isAdmin?: boolean }) {
  const router = useRouter();
  const [payments, setPayments] = useState<ActionPayment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    paymentApi.getPendingActions()
      .then(res => setPayments(res.payments))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="card-surface p-5 flex items-center justify-center h-24">
        <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
      </div>
    );
  }

  if (payments.length === 0) return null;

  const projectUrl = (p: ActionPayment) =>
    isAdmin ? `/dashboard/admin/projects/${p.project_id}` : `/dashboard/user/projects/${p.project_id}`;

  return (
    <div className="card-surface overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-main" />
          <h2 className="text-sm font-semibold text-slate-800">Payments Requiring Action</h2>
        </div>
        <span className="text-xs font-bold bg-main/10 text-main px-2 py-0.5 rounded-full">
          {payments.length}
        </span>
      </div>
      <ul className="divide-y divide-slate-100">
        {payments.map((p) => (
          <li key={p.id}>
            <button
              onClick={() => router.push(`${projectUrl(p)}?tab=payments`)}
              className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-slate-50 transition-colors text-left group"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium text-slate-900 truncate">{p.payment_number}</span>
                  <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${STATUS_COLORS[p.status] ?? ''}`}>
                    {p.status.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {p.project_title} · Ksh {Number(p.amount).toLocaleString()}
                </p>
                <p className="text-xs text-main mt-0.5">{ACTION_LABEL[p.status]}</p>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-slate-500 shrink-0 ml-3 transition-colors" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
