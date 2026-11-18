'use client';

import { Project, ProjectStatus } from '@/lib/types';
import { Search, FolderKanban, Eye, Pencil } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { MobileActionMenu, ActionItem } from '@/components/ui/MobileActionMenu';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';

interface ProjectTableProps {
  projects: Project[];
  loading?: boolean;
  showDepartment?: boolean;
  onView?: (project: Project) => void;
  onEdit?: (project: Project) => void;
  onRowClick?: (project: Project) => void;
}

const STATUS: Record<ProjectStatus, { dot: string; bg: string; text: string; label: string }> = {
  planned:     { dot: 'bg-blue-400',    bg: 'bg-blue-50',    text: 'text-blue-700',    label: 'Planned'     },
  in_progress: { dot: 'bg-amber-400',   bg: 'bg-amber-50',   text: 'text-amber-700',   label: 'In Progress' },
  delayed:     { dot: 'bg-red-400',     bg: 'bg-red-50',     text: 'text-red-700',     label: 'Delayed'     },
  completed:   { dot: 'bg-emerald-400', bg: 'bg-emerald-50', text: 'text-emerald-700', label: 'Completed'   },
  cancelled:   { dot: 'bg-slate-300',   bg: 'bg-slate-50',   text: 'text-slate-500',   label: 'Cancelled'   },
};

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' });
}

function fmtBudget(n: number | null) {
  if (!n) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return n.toLocaleString();
}

function isOverdue(project: Project) {
  return (
    new Date(project.end_date) < new Date() &&
    !['completed', 'cancelled'].includes(project.status)
  );
}

export function ProjectTable({ projects, loading, showDepartment = true, onView, onEdit, onRowClick }: ProjectTableProps) {
  const [q, setQ] = useState('');
  const { user, isAdmin } = useAuth();

  const filtered = projects.filter(p =>
    p.title.toLowerCase().includes(q.toLowerCase()) ||
    p.project_number.toLowerCase().includes(q.toLowerCase()) ||
    p.project_manager_name?.toLowerCase().includes(q.toLowerCase()) ||
    p.department_name?.toLowerCase().includes(q.toLowerCase())
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-9 w-64 animate-pulse rounded-lg bg-slate-100" />
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-100" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Search + count */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative max-w-xs flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search projects…"
            value={q}
            onChange={e => setQ(e.target.value)}
            className="pl-9"
          />
        </div>
        <span className="shrink-0 text-xs text-slate-400">
          {filtered.length} project{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <FolderKanban className="h-10 w-10 text-slate-300 mb-3" />
          <p className="text-sm font-medium text-slate-600">No projects found</p>
          <p className="text-xs text-slate-400 mt-1">{q ? 'Try a different search' : 'No projects yet'}</p>
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Project</TableHead>
              {showDepartment && <TableHead>Department</TableHead>}
              <TableHead>Manager</TableHead>
              <TableHead className="text-right">Budget</TableHead>
              <TableHead>End Date</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map(p => {
              const s = STATUS[p.status];
              const overdue = isOverdue(p);
              return (
                <TableRow
                  key={p.id}
                  onClick={() => onRowClick?.(p)}
                  className={onRowClick ? 'cursor-pointer' : ''}
                >
                  <TableCell>
                    <p className="font-semibold text-slate-800 truncate max-w-[180px]">{p.title}</p>
                    <p className="text-xs text-slate-400 mt-0.5 font-mono whitespace-nowrap">{p.project_number}</p>
                  </TableCell>
                  {showDepartment && (
                    <TableCell className="whitespace-nowrap">
                      <span className="text-slate-600">{p.department_name || '—'}</span>
                    </TableCell>
                  )}
                  <TableCell className="whitespace-nowrap">
                    <span className="text-slate-600">{p.project_manager_name || '—'}</span>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <span className="font-mono text-slate-700 text-xs">
                      {p.budget ? `Ksh ${fmtBudget(p.budget)}` : '—'}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className={`text-xs ${overdue ? 'font-semibold text-red-600' : 'text-slate-500'}`}>
                      {fmtDate(p.end_date)}
                      {overdue && <span className="ml-1 text-red-400">↑</span>}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${s.bg} ${s.text}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
                          {s.label}
                        </span>
                        {p.progress_percent > 0 && (
                          <span className="text-xs text-slate-400">{p.progress_percent}%</span>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-right" onClick={e => e.stopPropagation()}>
                    {(() => {
                      const actions: ActionItem[] = [];
                      if (onView) {
                        actions.push({
                          key: 'view',
                          icon: <Eye className="h-4 w-4" />,
                          label: 'View',
                          onClick: () => onView(p),
                          variant: 'default',
                        });
                      }
                      if (!isAdmin && p.project_manager_id === user?.id && onEdit) {
                        actions.push({
                          key: 'edit',
                          icon: <Pencil className="h-4 w-4" />,
                          label: 'Edit',
                          onClick: () => onEdit(p),
                          variant: 'primary',
                        });
                      }
                      return <MobileActionMenu actions={actions} className="opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity" />;
                    })()}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
