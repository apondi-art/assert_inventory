 
import { Request, Response } from 'express';
 
import db from '../config/db.config.js';
 
import { asyncHandler } from '../utils/asyncHandler.js';
 
import { User } from '../models/User.js';
 
import { Knex } from 'knex';
 

 
// --- Interfaces for Analytics Controller ---
 
interface DepartmentIdResult {
 
  department_id: string;
 
}
 

 
interface CountStatusResult {
 
  status: string;
 
  count: number;
 
}
 

 
interface DelayedCountResult {
 
  count: string; // Knex count() returns string
 
}
 

 
interface PendingPaymentResult {
 
  total: string; // Knex sum() returns string
 
}
 

 
interface ProjectQueryResult {
 
  id: string;
 
  project_number: string;
 
  title: string;
 
  end_date: string;
 
  status: string;
 
  department_id: string;
 
  project_manager_name: string;
 
  department_name: string;
 
}
 

 
interface AllProjectsQueryResult extends ProjectQueryResult {
 
  progress_percent: number;
 
  start_date: string;
 
  updated_at: string;
 
  requisition_id: string;
 
  requisition_status: string;
 
  requisition_number: string;
 
}
 

 
interface RequisitionByDepartmentResult {
 
  department_name: string;
 
  status: string;
 
  count: number;
 
  total_budget: number;
 
}
 

 
interface StalledRequisitionResult {
 
  id: string;
 
  requisition_number: string;
 
  status: string;
 
  created_at: string;
 
  department_name: string;
 
}
 

 
interface PaymentStatusTotal {
 
  status: string;
 
  total: string; // Knex sum() returns string
 
  count: number;
 
}
 

 
interface PaymentByProject {
 
  project_title: string;
 
  project_number: string;
 
  paid_total: string;
 
  pending_total: string;
 
  cancelled_total: string;
 
}
 

 
interface ComplaintOverviewResult {
 
  status: string;
 
  count: number;
 
}
 

 
interface ComplaintPriorityResult {
 
  priority: string;
 
  count: number;
 
}
 

 
interface ComplaintByDepartmentResult {
 
  department_name: string;
 
  status: string;
 
  count: number;
 
}
 

 
interface StalledComplaintResult {
 
  id: string;
 
  complaint_number: string;
 
  status: string;
 
  created_at: string;
 
  department_name: string;
 
}
 

 
// Custom Request type to include user
 
interface AuthenticatedRequest extends Request {
 
  user?: User;
 
}
 

 
// Returns department IDs for a dept_head user (can belong to multiple depts)
 
async function getDeptIds(userId: string): Promise<string[]> {
 
  const rows = await db('staff').where({ user_id: userId }).select('department_id') as DepartmentIdResult[];
 
  return rows.map((r) => r.department_id);
 
}
 

 
export const AnalyticsController = {
 
  getOverview: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
 
    const user = req.user;
 
    const isDeptHead = user?.role === 'dept_head';
 
    const deptIds = isDeptHead ? await getDeptIds(user!.id) : [];
 

 
    const today = new Date().toISOString().split('T')[0];
 

 
    let projectQuery = db('projects');
 
    let requisitionQuery = db('requisitions');
 
    let paymentsQuery = db('project_payments');
 

 
    if (isDeptHead && deptIds.length) {
 
      projectQuery = projectQuery.whereIn('department_id', deptIds);
 
      requisitionQuery = requisitionQuery.whereIn('department_id', deptIds);
 
      paymentsQuery = paymentsQuery
 
        .join('projects', 'project_payments.project_id', 'projects.id')
 
        .whereIn('projects.department_id', deptIds);
 
    }
 

 
    const [
 
      projectCounts,
 
      delayedCount,
 
      requisitionCounts,
 
      pendingPayments,
 
    ] = await Promise.all([
 
      projectQuery.clone().count('* as count').groupBy('status').select('status') as Promise<CountStatusResult[]>,
 
      projectQuery.clone()
 
        .where('end_date', '<', today)
 
        .whereNotIn('status', ['completed', 'cancelled', 'terminated'])
 
        .count('* as count')
 
        .first() as Promise<DelayedCountResult | undefined>,
 
      requisitionQuery.clone().count('* as count').groupBy('status').select('status') as Promise<CountStatusResult[]>,
 
      paymentsQuery.clone().where('project_payments.status', 'pending').sum('amount as total').first() as Promise<PendingPaymentResult | undefined>,
 
    ]);
 

 
    const projectsByStatus: Record<string, number> = {};
 
    for (const row of projectCounts) {
 
      projectsByStatus[row.status] = Number(row.count);
 
    }
 

 
    const requisitionsByStatus: Record<string, number> = {};
 
    for (const row of requisitionCounts) {
 
      requisitionsByStatus[row.status] = Number(row.count);
 
    }
 

 
    const totalProjects = Object.values(projectsByStatus).reduce((a, b) => a + b, 0);
 
    const completedProjects = projectsByStatus['completed'] || 0;
 
    const delayed = Number(delayedCount?.count || '0');
 

 
    const totalRequisitions = Object.values(requisitionsByStatus).reduce((a, b) => a + b, 0);
 
    const pendingApprovals = (requisitionsByStatus['pending'] || 0) + (requisitionsByStatus['reviewed'] || 0);
 

 
    res.json({
 
      projects: {
 
        total: totalProjects,
 
        delayed,
 
        completed: completedProjects,
 
        byStatus: projectsByStatus,
 
      },
 
      requisitions: {
 
        total: totalRequisitions,
 
        pendingApprovals,
 
        byStatus: requisitionsByStatus,
 
      },
 
      payments: {
 
        pendingTotal: Number(pendingPayments?.total || '0'),
 
      },
 
    });
 
  }),
 

 
  getProjects: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
 
    const user = req.user;
 
    const isDeptHead = user?.role === 'dept_head';
 
    const deptIds = isDeptHead ? await getDeptIds(user!.id) : [];
 

 
    const today = new Date().toISOString().split('T')[0];
 

 
    const applyDeptFilter = <T>(q: Knex.QueryBuilder<any, T>, tableName: string) => {
 
      if (isDeptHead && deptIds.length) {
 
        return q.whereIn(`${tableName}.department_id`, deptIds);
 
      }
 
      return q;
 
    }
 

 
    const [statusCounts, delayedProjects, allProjects] = await Promise.all([
 
      applyDeptFilter(
 
        db('projects')
 
          .count('* as count')
 
          .groupBy('status')
 
          .select('status'),
 
        'projects'
 
      ) as Promise<CountStatusResult[]>,
 
      applyDeptFilter(
 
        db('projects')
 
          .select(
 
            'projects.id',
 
            'projects.project_number',
 
            'projects.title',
 
            'projects.end_date',
 
            'projects.status',
 
            'projects.department_id',
 
            'projects.project_manager_name',
 
            'departments.name as department_name'
 
          )
 
          .leftJoin('departments', 'projects.department_id', 'departments.id')
 
          .where('projects.end_date', '<', today)
 
          .whereNotIn('projects.status', ['completed', 'cancelled', 'terminated'])
 
          .orderBy('projects.end_date', 'asc'),
 
        'projects'
 
      ) as Promise<ProjectQueryResult[]>,
 
      applyDeptFilter(
 
        db('projects')
 
          .select(
 
            'projects.id',
 
            'projects.project_number',
 
            'projects.title',
 
            'projects.status',
 
            'projects.progress_percent',
 
            'projects.start_date',
 
            'projects.end_date',
 
            'projects.project_manager_name',
 
            'projects.updated_at',
 
            'projects.requisition_id',
 
            'departments.name as department_name',
 
            'requisitions.status as requisition_status',
 
            'requisitions.requisition_number'
 
          )
 
          .leftJoin('departments', 'projects.department_id', 'departments.id')
 
          .leftJoin('requisitions', 'projects.requisition_id', 'requisitions.id')
 
          .orderBy('projects.created_at', 'desc'),
 
        'projects'
 
      ) as Promise<AllProjectsQueryResult[]>,
 
    ]);
 

 
    const byStatus: Record<string, number> = {};
 
    for (const row of statusCounts) {
 
      byStatus[row.status] = Number(row.count);
 
    }
 

 
    const todayDate = new Date(today);
 
    const delayed = delayedProjects.map(p => {
 
      const endDate = new Date(p.end_date);
 
      const daysOverdue = Math.floor((todayDate.getTime() - endDate.getTime()) / (1000 * 60 * 60 * 24));
 
      return { ...p, days_overdue: daysOverdue };
 
    });
 

 
    res.json({
 
      byStatus,
 
      delayed,
 
      projects: allProjects,
 
    });
 
  }),
 

 
  getRequisitions: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
 
    const user = req.user;
 
    const isDeptHead = user?.role === 'dept_head';
 
    const deptIds = isDeptHead ? await getDeptIds(user!.id) : [];
 

 
    const sevenDaysAgo = new Date();
 
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
 

 
    const applyDeptFilter = <T>(q: Knex.QueryBuilder<any, T>, tableName: string) => {
 
      if (isDeptHead && deptIds.length) {
 
        return q.whereIn(`${tableName}.department_id`, deptIds);
 
      }
 
      return q;
 
    }
 

 
    const [statusCounts, byDepartment, stalledRequisitions] = await Promise.all([
 
      applyDeptFilter(
 
        db('requisitions').count('* as count').groupBy('status').select('status'),
 
        'requisitions'
 
      ) as Promise<CountStatusResult[]>,
 
      applyDeptFilter(
 
        db('requisitions')
 
          .select(
 
            'departments.name as department_name',
 
            'requisitions.status',
 
            db.raw('COUNT(*) as count'),
 
            db.raw('SUM(requisitions.estimated_budget) as total_budget')
 
          )
 
          .leftJoin('departments', 'requisitions.department_id', 'departments.id')
 
          .groupBy('departments.name', 'requisitions.status')
 
          .orderBy('departments.name'),
 
        'requisitions'
 
      ) as Promise<RequisitionByDepartmentResult[]>,
 
      applyDeptFilter(
 
        db('requisitions')
 
          .select(
 
            'requisitions.id',
 
            'requisitions.requisition_number',
 
            'requisitions.status',
 
            'requisitions.created_at',
 
            'departments.name as department_name'
 
          )
 
          .leftJoin('departments', 'requisitions.department_id', 'departments.id')
 
          .whereIn('requisitions.status', ['pending', 'reviewed'])
 
          .where('requisitions.created_at', '<', sevenDaysAgo.toISOString())
 
          .orderBy('requisitions.created_at', 'asc'),
 
        'requisitions'
 
      ) as Promise<StalledRequisitionResult[]>,
 
    ]);
 

 
    const byStatus: Record<string, number> = {};
 
    for (const row of statusCounts) {
 
      byStatus[row.status] = Number(row.count);
 
    }
 

 
    const now = new Date();
 
    const stalled = stalledRequisitions.map(r => {
 
      const createdAt = new Date(r.created_at);
 
      const daysWaiting = Math.floor((now.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24));
 
      return { ...r, days_waiting: daysWaiting };
 
    });
 

 
    res.json({
 
      byStatus,
 
      byDepartment,
 
      stalled,
 
    });
 
  }),
 

 
  getPayments: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
 
    const user = req.user;
 
    const isDeptHead = user?.role === 'dept_head';
 
    const deptIds = isDeptHead ? await getDeptIds(user!.id) : [];
 

 
    const baseQuery = db('project_payments')
 
      .leftJoin('projects', 'project_payments.project_id', 'projects.id');
 

 
    const applyDeptFilter = <T>(q: Knex.QueryBuilder<any, T>, tableName: string) => {
 
      if (isDeptHead && deptIds.length) {
 
        return q.whereIn(`${tableName}.department_id`, deptIds);
 
      }
 
      return q;
 
    }
 

 
    const [statusTotals, byProject] = await Promise.all([
 
      applyDeptFilter(baseQuery.clone()
 
        .select('project_payments.status')
 
        .sum('project_payments.amount as total')
 
        .count('* as count')
 
        .groupBy('project_payments.status'),
 
        'project_payments'
 
      ) as Promise<PaymentStatusTotal[]>,
 
      applyDeptFilter(baseQuery.clone()
 
        .select(
 
          'projects.title as project_title',
 
          'projects.project_number',
 
          db.raw("SUM(CASE WHEN project_payments.status = 'paid' THEN project_payments.amount ELSE 0 END) as paid_total"),
 
          db.raw("SUM(CASE WHEN project_payments.status = 'pending' THEN project_payments.amount ELSE 0 END) as pending_total"),
 
          db.raw("SUM(CASE WHEN project_payments.status = 'cancelled' THEN project_payments.amount ELSE 0 END) as cancelled_total")
 
        )
 
        .groupBy('projects.id', 'projects.title', 'projects.project_number')
 
        .orderBy('projects.project_number'),
 
        'projects' // projects is the table being filtered
 
      ) as Promise<PaymentByProject[]>,
 
    ]);
 

 
    const totals: Record<string, { total: number; count: number }> = {};
 
    for (const row of statusTotals) {
 
      totals[row.status] = {
 
        total: Number(row.total || '0'),
 
        count: Number(row.count),
 
      };
 
    }
 

 
    res.json({
 
      totals,
 
      byProject,
 
    });
 
  }),
 

 
  getComplaints: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
 
    const user = req.user;
 
    const isDeptHead = user?.role === 'dept_head';
 
    const deptIds = isDeptHead ? await getDeptIds(user!.id) : [];
 

 
    const sevenDaysAgo = new Date();
 
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
 

 
    const applyDeptFilter = <T>(q: Knex.QueryBuilder<any, T>, tableName: string) => {
 
      if (isDeptHead && deptIds.length) {
 
        return q.whereIn(`${tableName}.department_id`, deptIds);
 
      }
 
      return q;
 
    }
 

 
    const [statusCounts, priorityCounts, byDepartment, stalledComplaints] = await Promise.all([
 
      applyDeptFilter(
 
        db('complaints').count('* as count').groupBy('status').select('status'),
 
        'complaints'
 
      ) as Promise<ComplaintOverviewResult[]>,
 
      applyDeptFilter(
 
        db('complaints').count('* as count').groupBy('priority').select('priority'),
 
        'complaints'
 
      ) as Promise<ComplaintPriorityResult[]>,
 
      applyDeptFilter(
 
        db('complaints')
 
          .select(
 
            'departments.name as department_name',
 
            'complaints.status',
 
            db.raw('COUNT(*) as count')
 
          )
 
          .leftJoin('departments', 'complaints.department_id', 'departments.id')
 
          .groupBy('departments.name', 'complaints.status')
 
          .orderBy('departments.name'),
 
        'complaints'
 
      ) as Promise<ComplaintByDepartmentResult[]>,
 
      applyDeptFilter(
 
        db('complaints')
 
          .select(
 
            'complaints.id',
 
            'complaint_number',
 
            'complaints.status',
 
            'complaints.created_at',
 
            'departments.name as department_name'
 
          )
 
          .leftJoin('departments', 'complaints.department_id', 'departments.id')
 
          .whereIn('complaints.status', ['submitted', 'assigned'])
 
          .where('complaints.created_at', '<', sevenDaysAgo.toISOString())
 
          .orderBy('complaints.created_at', 'asc'),
 
        'complaints'
 
      ) as Promise<StalledComplaintResult[]>,
 
    ]);
 

 
    const byStatus: Record<string, number> = {};
 
    for (const row of statusCounts) {
 
      byStatus[row.status] = Number(row.count);
 
    }
 

 
    const byPriority: Record<string, number> = {};
 
    for (const row of priorityCounts) {
 
      byPriority[row.priority] = Number(row.count);
 
    }
 

 
    const now = new Date();
 
    const stalled = stalledComplaints.map(c => {
 
      const createdAt = new Date(c.created_at);
 
      const daysWaiting = Math.floor((now.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24));
 
      return { ...c, days_waiting: daysWaiting };
 
    });
 

 
    res.json({
 
      byStatus,
 
      byPriority,
 
      byDepartment,
 
      stalled,
 
    });
 
  }),

  getAssets: asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const user = req.user;
    const isDeptHead = user?.role === 'dept_head';
    const deptIds = isDeptHead ? await getDeptIds(user!.id) : [];

    let query = db('assets')
      .select(
        'assets.asset_number',
        'assets.name',
        'assets.category',
        'assets.condition',
        'assets.status',
        'assets.verification_status',
        'departments.name as department_name',
      )
      .leftJoin('departments', 'assets.dept_id', 'departments.id')
      .whereNull('assets.deleted_at')
      .orderBy('assets.asset_number');

    if (isDeptHead && deptIds.length) {
      query = query.whereIn('assets.dept_id', deptIds);
    }

    const assets = await query;

    const byStatus = assets.reduce((acc: Record<string, number>, a: any) => {
      acc[a.status] = (acc[a.status] || 0) + 1;
      return acc;
    }, {});

    const byCategory = assets.reduce((acc: Record<string, number>, a: any) => {
      const cat = a.category || 'Uncategorised';
      acc[cat] = (acc[cat] || 0) + 1;
      return acc;
    }, {});

    res.json({ assets, byStatus, byCategory });
  }),

};
 