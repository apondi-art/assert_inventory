import db from '../config/db.config.js';

export interface ComplaintReportFilters {
  status?: string;
  category_id?: string;
  department_id?: string;
  assigned_to_officer_id?: string;
}

export const ComplaintReportService = {
  async getComplaintReportData(departmentIds?: string[], filters?: ComplaintReportFilters) {
    let query = db('complaints')
      .select(
        'complaints.complaint_number',
        'complaints.description',
        'complaint_categories.name as category_name',
        'departments.name as department_name',
        'complaints.priority',
        'complaints.status',
        'u.full_name as assigned_to_officer_name',
        'complaints.created_at',
        'complaints.resolved_at'
      )
      .leftJoin('departments', 'complaints.department_id', 'departments.id')
      .leftJoin('complaint_categories', 'complaints.category_id', 'complaint_categories.id')
      .leftJoin('users as u', 'complaints.assigned_to_officer_id', 'u.id')
      .orderBy('complaints.created_at', 'desc');

    // Apply department filter for non-admin users
    if (departmentIds && departmentIds.length > 0) {
      query = query.whereIn('complaints.department_id', departmentIds);
    }

    // Apply additional filters from query params
    if (filters) {
      if (filters.status) {
        query = query.where('complaints.status', filters.status);
      }
      if (filters.category_id) {
        query = query.where('complaints.category_id', filters.category_id);
      }
      if (filters.department_id) {
        query = query.where('complaints.department_id', filters.department_id);
      }
      if (filters.assigned_to_officer_id) {
        query = query.where('complaints.assigned_to_officer_id', filters.assigned_to_officer_id);
      }
    }

    return query;
  }
};
