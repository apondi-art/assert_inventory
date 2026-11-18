import db from '../config/db.config.js';

export const AnalyticsReportService = {
  async getFinancialReportData(departmentIds?: string[]) {
    let query = db('projects')
      .select(
        'projects.project_number',
        'projects.title',
        'departments.name as department',
        'projects.budget',
        db.raw("SUM(CASE WHEN project_payments.status = 'paid' THEN project_payments.amount ELSE 0 END) as paid_amount"),
        db.raw("SUM(CASE WHEN project_payments.status = 'pending' THEN project_payments.amount ELSE 0 END) as pending_amount")
      )
      .leftJoin('departments', 'projects.department_id', 'departments.id')
      .leftJoin('project_payments', 'projects.id', 'project_payments.project_id')
      .groupBy('projects.id', 'projects.project_number', 'projects.title', 'departments.name')
      .orderBy('projects.project_number');

    if (departmentIds && departmentIds.length > 0) {
      query = query.whereIn('projects.department_id', departmentIds);
    }

    return query;
  },

  async getProjectProgressReportData(departmentIds?: string[]) {
    let query = db('projects')
      .select(
        'projects.project_number',
        'projects.title',
        'departments.name as department',
        'projects.status',
        'projects.progress_percent',
        'projects.start_date',
        'projects.end_date',
        'projects.project_manager_name'
      )
      .leftJoin('departments', 'projects.department_id', 'departments.id')
      .orderBy('projects.project_number');

    if (departmentIds && departmentIds.length > 0) {
      query = query.whereIn('projects.department_id', departmentIds);
    }

    return query;
  },

  async getProcurementReportData(departmentIds?: string[]) {
    let query = db('requisitions')
      .select(
        'requisitions.requisition_number',
        'departments.name as department',
        'requisitions.item_description',
        'requisitions.estimated_budget',
        'requisitions.status',
        'u.full_name as requested_by',
        'requisitions.created_at'
      )
      .leftJoin('departments', 'requisitions.department_id', 'departments.id')
      .leftJoin('users as u', 'requisitions.requested_by', 'u.id')
      .orderBy('requisitions.created_at', 'desc');

    if (departmentIds && departmentIds.length > 0) {
      query = query.whereIn('requisitions.department_id', departmentIds);
    }

    return query;
  },

  async getComplaintsReportData(departmentIds?: string[]) {
    let query = db('complaints')
      .select(
        'complaints.complaint_number',
        'complaints.description',
        'departments.name as department',
        'complaint_categories.name as category',
        'complaints.status',
        'complaints.priority',
        'complaints.citizen_contact',
        'complaints.created_at',
        'complaints.resolved_at'
      )
      .leftJoin('departments', 'complaints.department_id', 'departments.id')
      .leftJoin('complaint_categories', 'complaints.category_id', 'complaint_categories.id')
      .orderBy('complaints.created_at', 'desc');

    if (departmentIds && departmentIds.length > 0) {
      query = query.whereIn('complaints.department_id', departmentIds);
    }

    return query;
  },

  convertToCSV(data: any[]) {
    if (data.length === 0) return '';
    const headers = Object.keys(data[0]).join(',');
    const rows = data.map(obj => 
      Object.values(obj).map(val => 
        typeof val === 'string' ? `"${val.replace(/"/g, '""')}"` : val
      ).join(',')
    );
    return [headers, ...rows].join('\n');
  }
};
