import React from 'react';
import { AssetConditionHistory, AssetTransaction, AssetActivity, Asset } from '../../lib/types';
import { format } from 'date-fns';
import { Clock, Activity, ArrowLeftRight, GitCommitHorizontal } from 'lucide-react';

interface AssetTimelineProps {
  asset: Asset;
  conditionHistory: AssetConditionHistory[];
  transactions: AssetTransaction[];
  activity: AssetActivity[];
}

type TimelineEvent = {
  id: string;
  type: 'condition_change' | 'transaction' | 'activity';
  date: Date;
  title: string;
  description: string | null;
  actor: string | null;
  status?: string;
  metadata?: {
    reason?: string | null;
    admin_notes?: string | null;
    notes?: string | null;
    [key: string]: unknown;
  };
};

const typeConfig = {
  activity: {
    dot: 'bg-blue-100 text-blue-600 border-blue-200',
    icon: Activity,
  },
  condition_change: {
    dot: 'bg-amber-100 text-amber-600 border-amber-200',
    icon: GitCommitHorizontal,
  },
  transaction: {
    dot: 'bg-purple-100 text-purple-600 border-purple-200',
    icon: ArrowLeftRight,
  },
};

const statusBadge: Record<string, string> = {
  rejected:            'bg-red-100 text-red-700',
  completed:           'bg-green-100 text-green-700',
  in_progress:         'bg-indigo-100 text-indigo-700',
  admin_approved:      'bg-blue-100 text-blue-700',
  awaiting_acceptance: 'bg-amber-100 text-amber-700',
  initiated:           'bg-slate-100 text-slate-600',
};

export const AssetTimeline: React.FC<AssetTimelineProps> = ({
  conditionHistory,
  transactions,
  activity,
}) => {
  const events: TimelineEvent[] = [
    ...activity.map(a => ({
      id: a.id,
      type: 'activity' as const,
      date: new Date(a.created_at),
      title: a.action.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
      description: a.description,
      actor: a.performed_by_name || 'System',
      metadata: a.details as TimelineEvent['metadata'],
    })),
    ...conditionHistory.map(h => ({
      id: h.id,
      type: 'condition_change' as const,
      date: new Date(h.created_at),
      title: 'Condition Updated',
      description: `Changed from ${h.from_condition} → ${h.to_condition}`,
      actor: h.changed_by_name || null,
      metadata: { notes: h.notes },
    })),
    ...transactions.map(t => ({
      id: t.id,
      type: 'transaction' as const,
      date: new Date(t.updated_at),
      title: `${t.type.charAt(0).toUpperCase() + t.type.slice(1)} — ${t.status.replace(/_/g, ' ')}`,
      description: t.type === 'transfer'
        ? `${t.from_dept_name} → ${t.to_dept_name}`
        : `${t.type.charAt(0).toUpperCase() + t.type.slice(1)} request`,
      actor: t.initiated_by_name || null,
      status: t.status,
      metadata: { reason: t.reason, admin_notes: t.admin_notes },
    })),
  ]
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .filter(e => !(e.type === 'activity' && e.title.startsWith('Transaction')));

  if (events.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-10 text-center">
        <p className="text-sm text-slate-400">No activity recorded yet.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
      <div className="px-5 py-4 border-b border-slate-100">
        <h3 className="font-semibold text-slate-900">Asset Lifecycle &amp; Activity Log</h3>
      </div>

      <div className="p-5">
        {events.map((event, idx) => {
          const cfg = typeConfig[event.type] ?? typeConfig.activity;
          const isInProgress = ['initiated', 'awaiting_acceptance', 'admin_approved', 'in_progress'].includes(event.status ?? '');
          const isLast = idx === events.length - 1;
          const DotIcon = isInProgress ? Clock : cfg.icon;

          return (
            <div key={`${event.type}-${event.id}`} className="flex gap-4">
              {/* Left column: dot + connector line */}
              <div className="flex flex-col items-center shrink-0">
                <div className={`w-8 h-8 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  event.status === 'rejected' ? 'bg-red-100 text-red-600 border-red-200' : cfg.dot
                }`}>
                  <DotIcon className={`w-3.5 h-3.5 ${isInProgress ? 'animate-pulse' : ''}`} />
                </div>
                {!isLast && <div className="w-0.5 bg-slate-200 flex-1 my-1" />}
              </div>

              {/* Right column: content */}
              <div className={`flex-1 min-w-0 ${isLast ? 'pb-0' : 'pb-6'}`}>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="font-semibold text-slate-900 text-sm">{event.title}</span>
                  {event.status && (
                    <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${statusBadge[event.status] ?? 'bg-slate-100 text-slate-600'}`}>
                      {event.status.replace(/_/g, ' ')}
                    </span>
                  )}
                  <span className="ml-auto text-[10px] text-slate-400 font-mono whitespace-nowrap">
                    {format(event.date, 'MMM d, yyyy · HH:mm')}
                  </span>
                </div>

                {event.description && (
                  <p className="text-sm text-slate-600">{event.description}</p>
                )}

                {event.metadata?.reason && (
                  <p className="text-xs text-slate-500 italic mt-2 bg-slate-50 border-l-2 border-slate-300 pl-2 py-1 rounded-r">
                    &quot;{event.metadata.reason}&quot;
                  </p>
                )}

                {event.metadata?.admin_notes && (
                  <p className="text-xs text-blue-600 italic mt-1.5 bg-blue-50 border-l-2 border-blue-300 pl-2 py-1 rounded-r">
                    Admin: &quot;{event.metadata.admin_notes}&quot;
                  </p>
                )}

                {event.metadata?.notes && (
                  <p className="text-xs text-slate-500 italic mt-1.5 bg-slate-50 border-l-2 border-slate-300 pl-2 py-1 rounded-r">
                    {event.metadata.notes}
                  </p>
                )}

                {event.actor && (
                  <p className="text-[11px] text-slate-400 mt-1.5">By {event.actor}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
