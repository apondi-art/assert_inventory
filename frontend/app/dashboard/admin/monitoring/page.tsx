'use client';

import { useEffect, useState } from 'react';
import { Activity, Clock, AlertTriangle } from 'lucide-react';
import { analyticsApi } from '@/lib/api';
import { Card, CardContent } from '@/components/ui/Card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ProjectRow {
  id: string;
  project_number: string;
  title: string;
  status: string;
  progress_percent: number;
  start_date: string;
  end_date: string;
  project_manager_name: string;
  department_name: string;
  requisition_status: string | null;
  requisition_number: string | null;
  updated_at: string;
  days_overdue?: number;
}

interface StalledRequisition {
  id: string;
  requisition_number: string;
  status: string;
  created_at: string;
  department_name: string;
  days_waiting: number;
}

interface StalledComplaint {
  id: string;
  complaint_number: string;
  status: string;
  created_at: string;
  department_name: string;
  days_waiting: number;
}

interface DelayedProject extends ProjectRow {
  days_overdue: number;
}

const STATUS_BADGE: Record<string, string> = {
  planned: 'bg-blue-100 text-blue-700',
  in_progress: 'bg-yellow-100 text-yellow-700',
  delayed: 'bg-red-100 text-red-700',
  completed: 'bg-green-100 text-green-700',
  cancelled: 'bg-gray-100 text-gray-600',
};

const REQ_BADGE: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-700',
  reviewed: 'bg-blue-100 text-blue-700',
  approved: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
  awarded: 'bg-purple-100 text-purple-700',
  implementation: 'bg-teal-100 text-teal-700',
  completed: 'bg-green-100 text-green-700',
};

function daysSince(dateStr: string): number {
  const d = new Date(dateStr);
  const now = new Date();
  return Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export default function MonitoringPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [delayed, setDelayed] = useState<DelayedProject[]>([]);
  const [stalled, setStalled] = useState<StalledRequisition[]>([]);
  const [stalledComplaints, setStalledComplaints] = useState<StalledComplaint[]>([]);

  useEffect(() => {
    Promise.all([analyticsApi.getProjects(), analyticsApi.getRequisitions(), analyticsApi.getComplaints()])
      .then(([proj, req, comp]) => {
        setProjects(proj.projects || []);
        setDelayed(proj.delayed || []);
        setStalled(req.stalled || []);
        setStalledComplaints(comp.stalled || []);
      })
      .catch(() => setError('Failed to load monitoring data'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Monitoring</h1>
        <p className="text-sm text-slate-500 mt-0.5">End-to-end project, procurement, and complaints pipeline status</p>
      </div>

      {loading && <p className="text-sm text-slate-400">Loading monitoring data…</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {!loading && !error && (
        <div className="space-y-6">
          {/* Section 1 — End-to-End Status */}
          <Card>
            <CardContent className="pt-5">
              <div className="flex items-center gap-2 mb-4">
                <Activity className="h-4 w-4 text-main" />
                <h2 className="text-sm font-semibold text-slate-700">End-to-End Status View</h2>
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Project #</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead>Requisition</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Manager</TableHead>
                    <TableHead className="text-right">Updated</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {projects.map(p => {
                    const daysUpdate = daysSince(p.updated_at);
                    return (
                      <TableRow key={p.id} className={p.status === 'delayed' ? 'bg-red-50/40' : ''}>
                        <TableCell className="whitespace-nowrap">
                          <span className="font-mono text-xs font-semibold text-main">{p.project_number}</span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className="font-medium text-slate-800">{p.title}</span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {p.requisition_status ? (
                            <div>
                              <p className="text-xs text-slate-400 mb-0.5">{p.requisition_number}</p>
                              <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${REQ_BADGE[p.requisition_status] || 'bg-slate-100 text-slate-600'}`}>
                                {p.requisition_status}
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400 text-xs">—</span>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_BADGE[p.status] || 'bg-slate-100 text-slate-600'}`}>
                            {p.status.replace('_', ' ')}
                          </span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className="text-slate-600">{p.project_manager_name}</span>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <span className={`text-xs font-medium ${daysUpdate > 14 ? 'text-red-600' : daysUpdate > 7 ? 'text-orange-500' : 'text-slate-400'}`}>
                            {daysUpdate}d
                          </span>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {projects.length === 0 && (
                    <TableRow><TableCell colSpan={6} className="py-10 text-center text-slate-400">No projects found.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Section 2 — Delayed Projects */}
          <Card>
            <CardContent className="pt-5">
              <div className="flex items-center gap-2 mb-4">
                <Clock className="h-4 w-4 text-red-500" />
                <h2 className="text-sm font-semibold text-slate-700">Delayed Projects</h2>
                {delayed.length > 0 && (
                  <span className="inline-flex rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">{delayed.length}</span>
                )}
              </div>
              {delayed.length === 0 ? (
                <p className="text-sm text-slate-400 py-4">No delayed projects.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Project</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Manager</TableHead>
                      <TableHead>End Date</TableHead>
                      <TableHead className="text-right">Overdue</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {delayed.map(p => (
                      <TableRow key={p.id} className="hover:bg-red-50/40">
                        <TableCell className="whitespace-nowrap">
                          <p className="font-medium text-slate-800">{p.title}</p>
                          <p className="text-xs text-slate-400 mt-0.5 font-mono">{p.project_number}</p>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className="text-slate-600">{p.department_name}</span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className="text-slate-600">{p.project_manager_name}</span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className="text-xs font-semibold text-red-600">{new Date(p.end_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })}</span>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <span className="inline-flex rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">{p.days_overdue}d</span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Section 3 — Stalled Requisitions */}
          <Card>
            <CardContent className="pt-5">
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                <h2 className="text-sm font-semibold text-slate-700">Stalled Requisitions</h2>
                <span className="text-xs text-slate-400">(pending/reviewed &gt; 7 days)</span>
                {stalled.length > 0 && (
                  <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">{stalled.length}</span>
                )}
              </div>
              {stalled.length === 0 ? (
                <p className="text-sm text-slate-400 py-4">No stalled requisitions.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Requisition #</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Waiting</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stalled.map(r => (
                      <TableRow key={r.id} className="hover:bg-amber-50/40">
                        <TableCell className="whitespace-nowrap">
                          <span className="font-mono text-xs font-semibold text-main">{r.requisition_number}</span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className="text-slate-600">{r.department_name}</span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className="text-xs text-slate-400">{new Date(r.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })}</span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${REQ_BADGE[r.status] || 'bg-slate-100 text-slate-600'}`}>
                            {r.status}
                          </span>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">{r.days_waiting}d</span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Section 4 — Stalled Complaints */}
          <Card>
            <CardContent className="pt-5">
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                <h2 className="text-sm font-semibold text-slate-700">Stalled Complaints</h2>
                <span className="text-xs text-slate-400">(submitted/assigned &gt; 7 days)</span>
                {stalledComplaints.length > 0 && (
                  <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">{stalledComplaints.length}</span>
                )}
              </div>
              {stalledComplaints.length === 0 ? (
                <p className="text-sm text-slate-400 py-4">No stalled complaints.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Complaint #</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Waiting</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stalledComplaints.map(r => (
                      <TableRow key={r.id} className="hover:bg-amber-50/40">
                        <TableCell className="whitespace-nowrap">
                          <span className="font-mono text-xs font-semibold text-main">{r.complaint_number}</span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className="text-slate-600">{r.department_name}</span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className="text-xs text-slate-400">{new Date(r.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })}</span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${r.status === 'submitted' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}`}>
                            {r.status}
                          </span>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">{r.days_waiting}d</span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
