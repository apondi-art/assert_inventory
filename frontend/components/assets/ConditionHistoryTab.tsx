'use client';

import { AssetConditionHistory } from '@/lib/types';
import { ArrowRight, Clock } from 'lucide-react';

const conditionColors: Record<string, { bg: string; text: string }> = {
  good: { bg: 'bg-green-100', text: 'text-green-800' },
  fair: { bg: 'bg-yellow-100', text: 'text-yellow-800' },
  poor: { bg: 'bg-orange-100', text: 'text-orange-800' },
  condemned: { bg: 'bg-red-100', text: 'text-red-800' },
};

function ConditionBadge({ condition }: { condition: string }) {
  const colors = conditionColors[condition] || { bg: 'bg-gray-100', text: 'text-gray-800' };
  return (
    <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-full capitalize ${colors.bg} ${colors.text}`}>
      {condition}
    </span>
  );
}

interface ConditionHistoryTabProps {
  entries: AssetConditionHistory[];
}

export function ConditionHistoryTab({ entries }: ConditionHistoryTabProps) {
  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-32 text-center border rounded-lg">
        <Clock className="h-8 w-8 text-slate-300 mb-2" />
        <p className="text-sm text-slate-500">No condition changes recorded yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {entries.map(entry => (
        <div key={entry.id} className="flex items-start gap-4 p-4 border rounded-lg bg-white">
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <ConditionBadge condition={entry.from_condition} />
              <ArrowRight className="h-4 w-4 text-slate-400" />
              <ConditionBadge condition={entry.to_condition} />
            </div>
            {entry.notes && (
              <p className="text-sm text-slate-600 mt-1">{entry.notes}</p>
            )}
            <p className="text-xs text-slate-500">
              {entry.changed_by_name && <span>by {entry.changed_by_name} • </span>}
              {new Date(entry.created_at).toLocaleString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
