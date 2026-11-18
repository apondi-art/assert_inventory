import db from '../config/db.config.js';

export interface ProjectArchive {
  id: string;
  original_project_id: string;
  project_data: any;
  archived_at: Date;
  archived_by?: string;
}

export const ProjectArchiveService = {
  async archiveOldProjects(archivedBy: string): Promise<number> {
    // Find projects completed more than 3 years ago
    const threeYearsAgo = new Date();
    threeYearsAgo.setFullYear(threeYearsAgo.getFullYear() - 3);

    const oldProjects = await db('projects')
      .where('status', 'completed')
      .where('completion_date', '<', threeYearsAgo)
      .whereNull('deleted_at')
      .select('*');

    let archivedCount = 0;

    for (const project of oldProjects) {
      try {
        // Get all related data
        const [
          documents,
          milestones,
          notes,
          payments,
          members,
          activities
        ] = await Promise.all([
          db('project_documents').where('project_id', project.id).whereNull('deleted_at'),
          db('milestones').where('project_id', project.id),
          db('project_notes').where('project_id', project.id),
          db('payments').where('project_id', project.id),
          db('project_members').where('project_id', project.id),
          db('project_activity').where('project_id', project.id)
        ]);

        // Archive the project with all related data
        await db('project_archives').insert({
          original_project_id: project.id,
          project_data: JSON.stringify({
            project,
            documents,
            milestones,
            notes,
            payments,
            members,
            activities
          }),
          archived_by: archivedBy
        });

        // Soft delete the project (don't actually delete, just mark as archived)
        await db('projects')
          .where('id', project.id)
          .update({ 
            deleted_at: new Date(),
            closure_reason: 'Automatically archived after 1 year of completion'
          });

        archivedCount++;
      } catch (err) {
        console.error(`Failed to archive project ${project.id}:`, err);
      }
    }

    return archivedCount;
  },

  async listArchivedProjects(): Promise<ProjectArchive[]> {
    return db('project_archives')
      .select('*')
      .orderBy('archived_at', 'desc');
  },

  async getArchivedProject(id: string): Promise<ProjectArchive | undefined> {
    return db('project_archives')
      .where('id', id)
      .first();
  },

  async restoreProject(archiveId: string): Promise<void> {
    const archive = await this.getArchivedProject(archiveId);
    if (!archive) {
      throw { status: 404, message: 'Archived project not found' };
    }

    const data = JSON.parse(archive.project_data);
    
    // Restore the project (remove deleted_at)
    await db('projects')
      .where('id', data.project.id)
      .update({ 
        deleted_at: null,
        closure_reason: null
      });

    // Note: We keep the archive record for audit trail
  }
};
