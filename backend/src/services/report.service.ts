import { ProjectReportModel, CreateReportInput, UpdateReportInput } from '../models/ProjectReport.js';
import { ProjectModel } from '../models/Project.js';

const TERMINAL_PROJECT_STATUSES = ['completed', 'cancelled'];

export const ReportService = {
  async create(input: CreateReportInput) {
    const project = await ProjectModel.findById(input.project_id);
    if (!project) {
      throw { status: 404, message: 'Project not found' };
    }
    if (TERMINAL_PROJECT_STATUSES.includes(project.status)) {
      throw { status: 400, message: `Cannot create reports for a ${project.status} project` };
    }

    const report = await ProjectReportModel.create(input);
    return ProjectReportModel.findById(report.id);
  },

  async getById(id: string) {
    return ProjectReportModel.findById(id);
  },

  async getByProjectId(projectId: string) {
    return ProjectReportModel.findByProjectId(projectId);
  },

  async update(id: string, data: UpdateReportInput) {
    const existing = await ProjectReportModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Report not found' };
    }

    const project = await ProjectModel.findById(existing.project_id);
    if (project && TERMINAL_PROJECT_STATUSES.includes(project.status)) {
      throw { status: 400, message: `Cannot edit reports for a ${project.status} project` };
    }

    await ProjectReportModel.update(id, data);
    return ProjectReportModel.findById(id);
  },

  async delete(id: string) {
    const existing = await ProjectReportModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Report not found' };
    }

    const project = await ProjectModel.findById(existing.project_id);
    if (project && TERMINAL_PROJECT_STATUSES.includes(project.status)) {
      throw { status: 400, message: `Cannot delete reports for a ${project.status} project` };
    }

    await ProjectReportModel.delete(id);
  },
};
