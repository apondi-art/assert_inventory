'use client';

import { useState, useEffect } from 'react';
import { requisitionApi } from '@/lib/api';
import { History, User, Edit, CheckCircle, XCircle, Banknote, Send, Eye, Play, FileText } from 'lucide-react';
import { format } from 'date-fns';

interface Activity {
  id: string;
  action: string;
  performed_by_name?: string;
  performed_at: string;
  details?: {
    reason?: string;
    changes?: string[];
    previous_values?: Record<string, any>;
    returned_to_status?: string;
    note?: string;
  };
}

const actionIcons: Record<string, React.ReactNode> = {
  EDITED: <Edit className="h-4 w-4 text-blue-500" />,
  SUBMITTED: <Send className="h-4 w-4 text-blue-500" />,
  REVIEWED: <Eye className="h-4 w-4 text-yellow-500" />,
  FINANCE_SUBMITTED_FOR_APPROVAL: <Banknote className="h-4 w-4 text-orange-500" />,
  FINANCE_REJECTED_RETURNED: <XCircle className="h-4 w-4 text-red-500" />,
  ADMIN_APPROVED: <CheckCircle className="h-4 w-4 text-green-600" />,
  ADMIN_REJECTED_RETURNED: <XCircle className="h-4 w-4 text-red-500" />,
  IMPLEMENTATION_STARTED: <Play className="h-4 w-4 text-indigo-500" />,
  IMPLEMENTATION_COMPLETED: <CheckCircle className="h-4 w-4 text-green-500" />,
  REVIEWER_ASSIGNED: <User className="h-4 w-4 text-purple-500" />,
  REVIEW_REJECTED: <XCircle className="h-4 w-4 text-red-400" />,
};

const actionLabels: Record<string, string> = {
  EDITED: 'Requisition Edited',
  SUBMITTED: 'Submitted for Review',
  REVIEWED: 'Reviewed by Department',
  FINANCE_SUBMITTED_FOR_APPROVAL: 'Submitted for Admin Approval',
  FINANCE_REJECTED_RETURNED: 'Rejected by Finance',
  ADMIN_APPROVED: 'Approved & Awarded by Admin',
  ADMIN_REJECTED_RETURNED: 'Rejected by Admin',
  IMPLEMENTATION_STARTED: 'Implementation Started',
  IMPLEMENTATION_COMPLETED: 'Implementation Completed',
  REVIEWER_ASSIGNED: 'Reviewer Assigned',
  REVIEW_REJECTED: 'Rejected by Reviewer',
};

interface ActivityLogProps {
  requisitionId: string;
}

export function ActivityLog({ requisitionId }: ActivityLogProps) {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);

  const loadActivities = async () => {
    try {
      setLoading(true);
      const data = await requisitionApi.getAuditTrail(requisitionId);
      setActivities(data.audit || []);
    } catch (err) {
      console.error('Failed to load activity log:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadActivities();
  }, [requisitionId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-main"></div>
      </div>
    );
  }

  if (activities.length === 0) {
    return (
      <div className="text-center py-8 text-slate-500">
        <FileText className="h-8 w-8 mx-auto mb-2 text-slate-300" />
        <p className="text-sm">No activity recorded yet</p>
      </div>
    );
  }

  // Get the most recent activity
  const latestActivity = activities[0];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold flex items-center gap-2 text-slate-900">
          <History className="h-5 w-5 text-slate-500" />
          Activity Log
        </h3>
        {latestActivity && (
          <span className="text-xs bg-main/10 text-main px-2 py-1 rounded-full">
            Latest: {actionLabels[latestActivity.action] || latestActivity.action}
          </span>
        )}
      </div>

      <div className="relative space-y-0 max-h-[500px] overflow-y-auto pr-2">
        {/* Timeline line */}
        <div className="absolute left-[19px] top-3 bottom-3 w-0.5 bg-slate-200"></div>

        {activities.map((activity, index) => (
          <div key={activity.id} className="relative flex gap-3 py-3">
            {/* Timeline dot */}
            <div className="relative z-10 flex-shrink-0">
              <div
                className={`w-2.5 h-2.5 rounded-full border-2 ${
                  index === 0
                    ? 'bg-main border-main'
                    : activity.action === 'FINANCE_REJECTED_RETURNED' ||
                      activity.action === 'ADMIN_REJECTED_RETURNED' ||
                      activity.action === 'REVIEW_REJECTED'
                    ? 'bg-amber-400 border-amber-400'
                    : activity.action === 'FINANCE_SUBMITTED_FOR_APPROVAL' ||
                      activity.action === 'ADMIN_APPROVED'
                    ? 'bg-green-400 border-green-400'
                    : 'bg-slate-300 border-slate-300'
                }`}
              ></div>
            </div>

            {/* Activity card */}
            <div
              className={`flex-1 p-3 rounded-lg border ${
                index === 0
                  ? 'bg-main/5 border-main/20'
                  : activity.action === 'FINANCE_REJECTED_RETURNED' ||
                    activity.action === 'ADMIN_REJECTED_RETURNED' ||
                    activity.action === 'REVIEW_REJECTED'
                  ? 'bg-amber-50 border-amber-200'
                  : 'bg-slate-50 border-slate-100'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  {actionIcons[activity.action] || <History className="h-4 w-4 text-slate-400" />}
                  <p className="font-medium text-slate-900 text-sm">
                    {actionLabels[activity.action] || activity.action}
                  </p>
                  {index === 0 && (
                    <span className="text-[10px] bg-main text-white px-1.5 py-0.5 rounded-full font-medium">
                      LATEST
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-500 whitespace-nowrap">
                  {format(new Date(activity.performed_at), 'MMM d, yyyy h:mm a')}
                </span>
              </div>

              <p className="text-xs text-slate-600 flex items-center gap-1 mt-1">
                <User className="h-3 w-3" />
                {activity.performed_by_name || 'Unknown'}
              </p>

              {activity.details?.reason && (
                <p className="text-xs text-slate-600 mt-2 bg-white/50 p-2 rounded">
                  <span className="font-medium">Reason:</span> {activity.details.reason}
                </p>
              )}

              {activity.details?.returned_to_status && (
                <p className="text-xs text-amber-600 mt-1">
                  <span className="font-medium">Returned to:</span>{' '}
                  <span className="capitalize">{activity.details.returned_to_status}</span>
                </p>
              )}

              {activity.details?.note && (
                <p className="text-xs text-slate-500 mt-1 italic">{activity.details.note}</p>
              )}

              {activity.details?.changes && activity.details.changes.length > 0 && (
                <div className="mt-2 text-xs">
                  <p className="text-slate-600 font-medium mb-1">Changes:</p>
                  <ul className="list-disc list-inside space-y-0.5 text-slate-600">
                    {activity.details.changes.map((change, idx) => (
                      <li key={idx}>{change}</li>
                    ))}
                  </ul>
                </div>
              )}

              {activity.details?.previous_values && activity.action === 'EDITED' && (
                <div className="mt-2 text-xs">
                  <p className="text-slate-500 font-medium mb-1">Previous Values:</p>
                  <div className="space-y-1">
                    {Object.entries(activity.details.previous_values).map(([key, value]) =>
                      value ? (
                        <p key={key} className="text-slate-600">
                          <span className="capitalize">{key.replace(/_/g, ' ')}:</span>{' '}
                          <span className="text-slate-500">
                            {typeof value === 'number'
                              ? `Ksh ${value.toLocaleString()}`
                              : String(value)}
                          </span>
                        </p>
                      ) : null
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
