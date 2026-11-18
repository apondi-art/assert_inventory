'use client';

import { useState, useEffect } from 'react';
import { projectApi } from '@/lib/api';
import { ProjectActivity } from '@/lib/types';
import { Loader2, History, User, Clock, Info } from 'lucide-react';

interface ActivityTabProps {
  projectId: string;
}

export function ActivityTab({ projectId }: ActivityTabProps) {
  const [activities, setActivities] = useState<ProjectActivity[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchActivity = async () => {
      try {
        const data = await projectApi.getActivity(projectId);
        setActivities(data.activities);
      } catch (err) {
        console.error('Failed to fetch project activity:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchActivity();
  }, [projectId]);

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusBadge = (status: string | null) => {
    if (!status) return null;
    const colors: Record<string, string> = {
      planned: 'bg-gray-100 text-gray-700',
      in_progress: 'bg-blue-100 text-blue-700',
      delayed: 'bg-yellow-100 text-yellow-700',
      completed: 'bg-green-100 text-green-700',
      cancelled: 'bg-red-100 text-red-700',
    };
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${colors[status] || 'bg-gray-100 text-gray-600'}`}>
        {status.replace('_', ' ')}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-32">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (activities.length === 0) {
    return (
      <div className="text-center py-12 border rounded-lg bg-slate-50/50">
        <History className="h-8 w-8 text-slate-300 mx-auto mb-2" />
        <p className="text-slate-500 text-sm">No activity recorded for this project yet.</p>
      </div>
    );
  }

  return (
    <div className="relative space-y-0 pb-8">
      {/* Vertical line */}
      <div className="absolute left-[17px] top-2 bottom-0 w-0.5 bg-slate-200" />

      {activities.map((activity) => (
        <div key={activity.id} className="relative pl-12 pb-8 last:pb-0">
          {/* Dot */}
          <div className="absolute left-0 top-1.5 h-[36px] w-[36px] rounded-full border-4 border-white bg-slate-100 flex items-center justify-center z-10 shadow-sm">
            {activity.action === 'status_change' ? (
              <Clock className="h-4 w-4 text-slate-500" />
            ) : (
              <Info className="h-4 w-4 text-slate-500" />
            )}
          </div>

          <div className="bg-white border rounded-lg p-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
              <h4 className="font-semibold text-slate-900 capitalize">
                {activity.action.replace('_', ' ')}
              </h4>
              <span className="text-xs text-slate-400 font-medium">
                {formatDate(activity.created_at)}
              </span>
            </div>

            <div className="space-y-2">
              {activity.action === 'status_change' && (
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <span>Changed status from</span>
                  {getStatusBadge(activity.from_status)}
                  <span>to</span>
                  {getStatusBadge(activity.to_status)}
                </div>
              )}

              {activity.description && (
                <p className="text-sm text-slate-700 bg-slate-50 p-2.5 rounded border-l-4 border-slate-300 italic">
                  &quot;{activity.description}&quot;
                </p>
              )}

              <div className="flex items-center gap-1.5 pt-1">
                <div className="h-5 w-5 rounded-full bg-slate-100 flex items-center justify-center">
                  <User className="h-3 w-3 text-slate-500" />
                </div>
                <span className="text-xs font-medium text-slate-500">
                  {activity.performed_by_name || 'System'}
                </span>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
