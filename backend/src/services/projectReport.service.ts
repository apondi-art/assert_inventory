import db from '../config/db.config.js';

export const ProjectReportService = {
  async getProjectReportData(departmentIds?: string[]) {
    let query = db('projects')
      .select(
        'projects.project_number',
        'projects.title',
        'departments.name as department_name',
        'projects.project_manager_name',
        'projects.status',
        'projects.progress_percent',
        'projects.budget',
        'projects.start_date',
        'projects.end_date',
        'projects.created_at'
      )
      .leftJoin('departments', 'projects.department_id', 'departments.id')
      .whereNull('projects.deleted_at')
      .orderBy('projects.project_number');

    if (departmentIds && departmentIds.length > 0) {
      query = query.whereIn('projects.department_id', departmentIds);
    }

    return query;
  }
};
