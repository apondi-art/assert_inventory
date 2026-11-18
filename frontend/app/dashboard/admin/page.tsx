'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  FolderKanban,
  Clock,
  CheckCircle2,
  FileText,
  Hourglass,
  Wallet,
  Building2,
  Users,
  BarChart3,
  Activity,
  TrendingUp,
  ArrowUpRight,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { analyticsApi, complaintApi } from '@/lib/api';
import { PaymentActionsWidget } from '@/components/projects/PaymentActionsWidget';

// ─── Types ────────────────────────────────────────────────────────────────────

interface OverviewData {
  projects: { total: number; delayed: number; completed: number; byStatus: Record<string, number> };
  requisitions: { total: number; pendingApprovals: number; byStatus: Record<string, number> };
  payments: { pendingTotal: number };
}

interface ComplaintStats {
  total: number;
  submitted: number;
  resolved: number;
  closed: number;
  urgent: number;
  high: number;
  avg_resolution_hours: number;
}

interface DelayedProject {
  id: string;
  project_number: string;
  title: string;
  department_name: string;
  end_date: string;
  days_overdue: number;
}

interface ProjectsData {
  byStatus: Record<string, number>;
  delayed: DelayedProject[];
}

// ─── Status config ────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, { dot: string; bg: string; text: string; label: string }> = {
  planned:     { dot: 'bg-blue-400',   bg: 'bg-blue-50',   text: 'text-blue-700',   label: 'Planned'     },
  in_progress: { dot: 'bg-amber-400',  bg: 'bg-amber-50',  text: 'text-amber-700',  label: 'In Progress' },
  delayed:     { dot: 'bg-red-400',    bg: 'bg-red-50',    text: 'text-red-700',    label: 'Delayed'     },
  completed:   { dot: 'bg-emerald-400',bg: 'bg-emerald-50',text: 'text-emerald-700',label: 'Completed'   },
  cancelled:   { dot: 'bg-slate-300',  bg: 'bg-slate-50',  text: 'text-slate-600',  label: 'Cancelled'   },
};

// ─── KPI Card ─────────────────────────────────────────────────────────────────

function KpiCard({
  title,
  value,
  icon: Icon,
  iconBg,
  iconColor,
  sub,
  href,
}: {
  title: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  iconColor: string;
  sub?: string;
  href?: string;
}) {
  const inner = (
    <div className="group bg-white rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow duration-200 flex items-center gap-4">
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
        <Icon className={`h-5 w-5 ${iconColor}`} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm text-slate-500 font-medium truncate">{title}</p>
          <p className="ml-auto shrink-0 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
        </div>
        {sub && <p className="mt-0.5 text-xs text-slate-400">{sub}</p>}
      </div>
      <ArrowUpRight className={`h-4 w-4 text-slate-300 shrink-0 transition-opacity ${href ? 'opacity-0 group-hover:opacity-100' : 'invisible'}`} />
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

// ─── Section heading ──────────────────────────────────────────────────────────

function SectionHeading({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-base font-semibold text-slate-800">{title}</h2>
      {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [projectsData, setProjectsData] = useState<ProjectsData | null>(null);
  const [complaintStats, setComplaintStats] = useState<ComplaintStats | null>(null);
  const [loading, setLoading] = useState(true);

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const today = new Date().toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

  useEffect(() => {
    Promise.all([analyticsApi.getOverview(), analyticsApi.getProjects(), complaintApi.getStats()])
      .then(([ov, pr, cs]) => {
        setOverview(ov);
        setProjectsData(pr);
        setComplaintStats(cs.stats);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const kpis = [
    {
      title: 'Total Projects',
      value: overview?.projects.total ?? '—',
      icon: FolderKanban,
      iconBg: 'bg-cyan-50',
      iconColor: 'text-cyan-600',
      href: '/dashboard/admin/projects',
    },
    {
      title: 'Delayed Projects',
      value: overview?.projects.delayed ?? '—',
      icon: Clock,
      iconBg: 'bg-red-50',
      iconColor: 'text-red-500',
      sub: overview?.projects.delayed ? `Needs attention` : undefined,
    },
    {
      title: 'Completed',
      value: overview?.projects.completed ?? '—',
      icon: CheckCircle2,
      iconBg: 'bg-emerald-50',
      iconColor: 'text-emerald-600',
    },
    {
      title: 'Requisitions',
      value: overview?.requisitions.total ?? '—',
      icon: FileText,
      iconBg: 'bg-violet-50',
      iconColor: 'text-violet-600',
      href: '/dashboard/admin/requisitions',
    },
    {
      title: 'Pending Approvals',
      value: overview?.requisitions.pendingApprovals ?? '—',
      icon: Hourglass,
      iconBg: 'bg-amber-50',
      iconColor: 'text-amber-600',
      sub: overview?.requisitions.pendingApprovals ? 'Awaiting action' : undefined,
    },
    {
      title: 'Payments Pending',
      value: overview ? `${(overview.payments.pendingTotal / 1000).toFixed(0)}K` : '—',
      icon: Wallet,
      iconBg: 'bg-teal-50',
      iconColor: 'text-teal-600',
      sub: overview ? `Ksh ${overview.payments.pendingTotal.toLocaleString()}` : undefined,
    },
    {
      title: 'Total Complaints',
      value: complaintStats?.total ?? '—',
      icon: AlertCircle,
      iconBg: 'bg-orange-50',
      iconColor: 'text-orange-600',
      href: '/dashboard/admin/complaints',
    },
    {
      title: 'Urgent Complaints',
      value: complaintStats?.urgent ?? '—',
      icon: AlertCircle,
      iconBg: 'bg-red-50',
      iconColor: 'text-red-600',
      sub: complaintStats?.urgent ? 'Needs immediate attention' : undefined,
    },
  ];

  const quickActions = [
    { label: 'Departments',  desc: 'Manage structure',      href: '/dashboard/admin/departments',            icon: Building2, color: 'text-blue-600',   bg: 'bg-blue-50'   },
    { label: 'Staff',        desc: 'Manage team members',   href: '/dashboard/admin/staff',                  icon: Users,     color: 'text-violet-600', bg: 'bg-violet-50' },
    { label: 'Reports',      desc: 'Export & analyse data', href: '/dashboard/admin/reports',                icon: BarChart3, color: 'text-cyan-600',   bg: 'bg-cyan-50'   },
    { label: 'Monitoring',    desc: 'Track pipeline health',href: '/dashboard/admin/monitoring',             icon: Activity,  color: 'text-emerald-600',bg: 'bg-emerald-50'},
    { label: 'Complaints',    desc: 'Manage citizen complaints',href: '/dashboard/admin/complaints',           icon: AlertCircle,color: 'text-orange-600', bg: 'bg-orange-50' },
  ];

  const totalProjects = overview?.projects.total || 1;

  return (
    <div className="space-y-8">

      {/* ── Header ── */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {greeting()}, {user?.full_name?.split(' ')[0]} 👋
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">{today}</p>
        </div>
        {overview?.projects.delayed ? (
          <Link
            href="/dashboard/admin/monitoring"
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100 transition-colors"
          >
            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
            {overview.projects.delayed} delayed project{overview.projects.delayed !== 1 ? 's' : ''}
          </Link>
        ) : null}
      </div>

      {/* ── KPI Grid ── */}
      <section>
        <SectionHeading title="Overview" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          {kpis.map((kpi, i) => (
            <KpiCard key={i} {...kpi} />
          ))}
        </div>
      </section>

      {/* ── Payment Actions ── */}
      <PaymentActionsWidget isAdmin={true} />

      {/* ── Middle row: Pipeline + Delayed ── */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-5">

        {/* Project Pipeline */}
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm p-5">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-800">Project Pipeline</h2>
              <p className="text-xs text-slate-400 mt-0.5">{overview?.projects.total ?? 0} total projects</p>
            </div>
            <TrendingUp className="h-4 w-4 text-slate-300" />
          </div>

          {loading ? (
            <div className="space-y-3 animate-pulse">
              {[1,2,3,4].map(i => (
                <div key={i} className="h-8 rounded-lg bg-slate-100" />
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {Object.entries(projectsData?.byStatus ?? {}).map(([status, count]) => {
                const cfg = STATUS_CONFIG[status] ?? { dot: 'bg-slate-300', bg: 'bg-slate-50', text: 'text-slate-600', label: status };
                const pct = Math.round((count / totalProjects) * 100);
                return (
                  <div key={status} className="flex items-center gap-3">
                    <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${cfg.dot}`} />
                    <span className="flex-1 text-xs text-slate-600 capitalize">{cfg.label}</span>
                    <div className="flex items-center gap-2">
                      <div className="w-20 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className={`h-full rounded-full ${cfg.dot}`} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-5 text-right text-xs font-semibold text-slate-700">{count}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Delayed Projects */}
        <div className="lg:col-span-3 bg-white rounded-xl shadow-sm p-5">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-800">Delayed Projects</h2>
              <p className="text-xs text-slate-400 mt-0.5">End date passed, not yet completed</p>
            </div>
            <Link
              href="/dashboard/admin/monitoring"
              className="text-xs font-medium text-cyan-600 hover:text-cyan-700 flex items-center gap-0.5"
            >
              View all <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3 animate-pulse">
              {[1,2,3].map(i => <div key={i} className="h-12 rounded-lg bg-slate-100" />)}
            </div>
          ) : projectsData?.delayed.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <CheckCircle2 className="h-10 w-10 text-emerald-300 mb-2" />
              <p className="text-sm text-slate-500 font-medium">All projects on schedule</p>
              <p className="text-xs text-slate-400 mt-0.5">No delayed projects right now</p>
            </div>
          ) : (
            <div className="space-y-1">
              {projectsData?.delayed.slice(0, 6).map(p => (
                <div
                  key={p.id}
                  className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-50 transition-colors"
                >
                  <div className="h-8 w-8 shrink-0 rounded-lg bg-red-50 flex items-center justify-center">
                    <Clock className="h-4 w-4 text-red-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-800 truncate">{p.title}</p>
                    <p className="text-xs text-slate-400">{p.department_name}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-600">
                      +{p.days_overdue}d
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── Quick Actions ── */}
      <section>
        <SectionHeading title="Quick Actions" sub="Jump to a section" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-5">
          {quickActions.map(action => (
            <Link
              key={action.href}
              href={action.href}
              className="group bg-white rounded-xl shadow-sm p-5 flex items-center gap-4 hover:shadow-md transition-all duration-200"
            >
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${action.bg} transition-colors`}>
                <action.icon className={`h-5 w-5 ${action.color}`} />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-800">{action.label}</p>
                <p className="text-xs text-slate-400 mt-0.5">{action.desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
