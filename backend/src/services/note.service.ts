import { ProjectNoteModel, CreateNoteInput, NoteType } from '../models/ProjectNote.js';
import { ProjectModel } from '../models/Project.js';

const TERMINAL_PROJECT_STATUSES = ['completed', 'cancelled'];

export const NoteService = {
  async create(input: CreateNoteInput) {
    const project = await ProjectModel.findById(input.project_id);
    if (!project) {
      throw { status: 404, message: 'Project not found' };
    }
    if (TERMINAL_PROJECT_STATUSES.includes(project.status)) {
      throw { status: 400, message: `Cannot add notes to a ${project.status} project` };
    }

    const note = await ProjectNoteModel.create(input);
    
    // Log activity
    await ProjectModel.logActivity({
      project_id: input.project_id,
      action: 'note_created',
      performed_by: input.created_by,
      details: {
        note_id: note.id,
        note_type: input.note_type,
        content_preview: input.content.substring(0, 100)
      },
      description: null,
      from_status: null,
      to_status: null
    });
    
    return ProjectNoteModel.findById(note.id);
  },

  async getById(id: string) {
    return ProjectNoteModel.findById(id);
  },

  async getByProjectId(projectId: string) {
    return ProjectNoteModel.findByProjectId(projectId);
  },

  async update(id: string, data: { content?: string; note_type?: NoteType }, editedBy: string) {
    const existing = await ProjectNoteModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Note not found' };
    }

    const project = await ProjectModel.findById(existing.project_id);
    if (project && TERMINAL_PROJECT_STATUSES.includes(project.status)) {
      throw { status: 400, message: `Cannot edit notes for a ${project.status} project` };
    }

    const updateData: any = {};
    if (data.note_type) {
      updateData.note_type = data.note_type;
    }

    if (data.content && data.content !== existing.content) {
      // Append previous content to edit_history
      const history = Array.isArray(existing.edit_history) ? existing.edit_history : [];
      history.push({
        edited_by: editedBy,
        edited_at: new Date().toISOString(),
        previous_content: existing.content,
      });
      updateData.edit_history = JSON.stringify(history);
      updateData.content = data.content;
    }

    await ProjectNoteModel.update(id, updateData);
    
    // Log activity
    await ProjectModel.logActivity({
      project_id: existing.project_id,
      action: 'note_updated',
      performed_by: editedBy,
      details: {
        note_id: id,
        note_type: data.note_type || existing.note_type,
        content_preview: (data.content || existing.content).substring(0, 100)
      },
      description: null,
      from_status: null,
      to_status: null
    });
    
    return ProjectNoteModel.findById(id);
  },

  async delete(id: string, deletedBy: string) {
    const existing = await ProjectNoteModel.findById(id);
    if (!existing) {
      throw { status: 404, message: 'Note not found' };
    }

    const project = await ProjectModel.findById(existing.project_id);
    if (project && TERMINAL_PROJECT_STATUSES.includes(project.status)) {
      throw { status: 400, message: `Cannot delete notes for a ${project.status} project` };
    }

    await ProjectNoteModel.delete(id);
    
    // Log activity
    await ProjectModel.logActivity({
      project_id: existing.project_id,
      action: 'note_deleted',
      performed_by: deletedBy,
      details: {
        note_id: id,
        note_type: existing.note_type,
        content_preview: existing.content.substring(0, 100)
      },
      description: null,
      from_status: null,
      to_status: null
    });
  },
};
