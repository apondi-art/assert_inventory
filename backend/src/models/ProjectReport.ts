import db from '../config/db.config.js';

export type ReportType = 'site_visit' | 'progress' | 'completion' | 'other';

export interface ProjectReport {
  id: string;
  project_id: string;
  implementation_id: string | null;
  report_type: ReportType;
  title: string;
  content: string;
  reporting_officer_id: string;
  report_date: string;
  created_at: Date;
  updated_at: Date;
  // Joined fields
  reporting_officer_name?: string;
}

export interface CreateReportInput {
  project_id: string;
  implementation_id?: string;
  report_type: ReportType;
  title: string;
  content: string;
  reporting_officer_id: string;
  report_date: string;
}

export interface UpdateReportInput {
  report_type?: ReportType;
  title?: string;
  content?: string;
  report_date?: string;
  implementation_id?: string | null;
}

export const ProjectReportModel = {
  async findById(id: string): Promise<ProjectReport | undefined> {
    return db('project_reports')
      .select(
        'project_reports.*',
        'u.full_name as reporting_officer_name'
      )
      .leftJoin('users as u', 'project_reports.reporting_officer_id', 'u.id')
      .where('project_reports.id', id)
      .first();
  },

  async findByProjectId(projectId: string): Promise<ProjectReport[]> {
    return db('project_reports')
      .select(
        'project_reports.*',
        'u.full_name as reporting_officer_name'
      )
      .leftJoin('users as u', 'project_reports.reporting_officer_id', 'u.id')
      .where('project_reports.project_id', projectId)
      .orderBy('project_reports.report_date', 'desc');
  },

  async create(data: CreateReportInput): Promise<ProjectReport> {
    const [report] = await db('project_reports')
      .insert({
        project_id: data.project_id,
        implementation_id: data.implementation_id || null,
        report_type: data.report_type,
        title: data.title,
        content: data.content,
        reporting_officer_id: data.reporting_officer_id,
        report_date: data.report_date,
      })
      .returning('*');
    return report;
  },

  async update(id: string, data: UpdateReportInput): Promise<ProjectReport | undefined> {
    const [report] = await db('project_reports')
      .where({ id })
      .update({
        ...data,
        updated_at: db.fn.now(),
      })
      .returning('*');
    return report;
  },

  async delete(id: string): Promise<void> {
    await db('project_reports').where({ id }).delete();
  },
};
