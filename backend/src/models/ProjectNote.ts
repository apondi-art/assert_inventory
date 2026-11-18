import db from '../config/db.config.js';

export type NoteType = 'risk' | 'challenge' | 'observation' | 'general';

export interface EditHistoryEntry {
  edited_by: string;
  edited_by_name?: string;
  edited_at: string;
  previous_content: string;
}

export interface ProjectNote {
  id: string;
  project_id: string;
  note_type: NoteType;
  content: string;
  created_by: string;
  edit_history: EditHistoryEntry[];
  created_at: Date;
  updated_at: Date;
  // Joined fields
  created_by_name?: string;
}

export interface CreateNoteInput {
  project_id: string;
  note_type: NoteType;
  content: string;
  created_by: string;
}

export interface UpdateNoteInput {
  note_type?: NoteType;
  content?: string;
}

export const ProjectNoteModel = {
  async findById(id: string): Promise<ProjectNote | undefined> {
    return db('project_notes')
      .select(
        'project_notes.*',
        'u.full_name as created_by_name'
      )
      .leftJoin('users as u', 'project_notes.created_by', 'u.id')
      .where('project_notes.id', id)
      .first();
  },

  async findByProjectId(projectId: string): Promise<ProjectNote[]> {
    return db('project_notes')
      .select(
        'project_notes.*',
        'u.full_name as created_by_name'
      )
      .leftJoin('users as u', 'project_notes.created_by', 'u.id')
      .where('project_notes.project_id', projectId)
      .orderBy('project_notes.created_at', 'desc');
  },

  async create(data: CreateNoteInput): Promise<ProjectNote> {
    const [note] = await db('project_notes')
      .insert({
        project_id: data.project_id,
        note_type: data.note_type,
        content: data.content,
        created_by: data.created_by,
        edit_history: JSON.stringify([]),
      })
      .returning('*');
    return note;
  },

  async update(id: string, data: UpdateNoteInput & { edit_history?: string }): Promise<ProjectNote | undefined> {
    const updateData: any = { ...data, updated_at: db.fn.now() };
    const [note] = await db('project_notes')
      .where({ id })
      .update(updateData)
      .returning('*');
    return note;
  },

  async delete(id: string): Promise<void> {
    await db('project_notes').where({ id }).delete();
  },
};
