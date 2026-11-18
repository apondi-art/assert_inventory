 
 
import db from '../config/db.config.js';
import { Knex } from 'knex'; // Import Knex for typing

export type MilestoneStatus = 'pending' | 'in_progress' | 'completed';

export interface Milestone {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  status: MilestoneStatus;
  assigned_to: string | null;
  created_by: string | null;
  started_by: string | null;
  started_at: string | null;
  completed_by: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  // Joined fields
  assigned_to_name?: string;
  created_by_name?: string;
  started_by_name?: string;
  completed_by_name?: string;
}

export interface MilestoneDocument {
  id: string;
  milestone_id: string;
  stage: 'creation' | 'start' | 'completion';
  file_name: string;
  file_path: string;
  uploaded_by: string | null;
  uploaded_at: string;
  uploaded_by_name?: string;
}

export interface MilestoneActivity {
  id: string;
  milestone_id: string;
  action: 'created' | 'assigned' | 'started' | 'completed' | 'updated';
  performed_by: string | null;
  performed_at: string;
  notes: string | null;
  performed_by_name?: string;
}

export interface CreateMilestoneInput {
  title: string;
  description?: string;
  due_date?: string;
  assigned_to?: string;
}

export interface UpdateMilestoneInput {
  title?: string;
  description?: string | null;
  due_date?: string | null;
  assigned_to?: string | null;
  status?: MilestoneStatus;
  started_by?: string | null;
  started_at?: string | null;
  completed_by?: string | null;
  completed_at?: string | null;
}

// Helper to apply common joins and selections for Milestone
const WITH_JOINS = <TRecord extends {} = Milestone, TResult extends {}[] = Milestone[]>(
  query: Knex.QueryBuilder<TRecord, TResult>
): Knex.QueryBuilder<TRecord, TResult> =>
  query
    .leftJoin('users as creator', 'project_milestones.created_by', 'creator.id')
    .leftJoin('users as assignee', 'project_milestones.assigned_to', 'assignee.id')
    .leftJoin('users as starter', 'project_milestones.started_by', 'starter.id')
    .leftJoin('users as completer', 'project_milestones.completed_by', 'completer.id')
    .select(
      'project_milestones.*',
      'creator.full_name as created_by_name',
      'assignee.full_name as assigned_to_name',
      'starter.full_name as started_by_name',
      'completer.full_name as completed_by_name'
    ) as unknown as Knex.QueryBuilder<TRecord, TResult>; // Type assertion to maintain chainability


export const MilestoneModel = {
  async findByProjectId(projectId: string): Promise<Milestone[]> {
    const query = WITH_JOINS(db<Milestone>('project_milestones'))
      .where('project_milestones.project_id', projectId)
      .orderBy('project_milestones.due_date', 'asc')
      .orderBy('project_milestones.created_at', 'asc');
    return query as unknown as Promise<Milestone[]>;
  },

  async findById(id: string): Promise<Milestone | undefined> {
    const query = WITH_JOINS(db<Milestone>('project_milestones'))
      .where('project_milestones.id', id)
      .first();
    return query as unknown as Promise<Milestone | undefined>;
  },

  async create(projectId: string, data: CreateMilestoneInput, createdBy: string): Promise<Milestone> {
    const [milestone] = await db<Milestone>('project_milestones')
      .insert({
        project_id: projectId,
        title: data.title,
        description: data.description || null,
        due_date: data.due_date || null,
        assigned_to: data.assigned_to || null,
        created_by: createdBy,
        status: 'pending',
      })
      .returning('*');
    return milestone;
  },

  async update(id: string, data: UpdateMilestoneInput): Promise<Milestone | undefined> {
    const [milestone] = await db<Milestone>('project_milestones')
      .where({ id })
      .update({ ...data, updated_at: db.fn.now() })
      .returning('*');
    return milestone;
  },

  async delete(id: string): Promise<void> {
    await db('project_milestones').where({ id }).delete();
  },

  async countByProjectId(projectId: string): Promise<{ total: number; completed: number }> {
    const rows = await db('project_milestones')
      .where({ project_id: projectId })
      .select(
        db.raw('COUNT(*) as total'),
        db.raw("COUNT(*) FILTER (WHERE status = 'completed') as completed")
      )
      .first();
    return {
      total: parseInt((rows as { total: string }).total, 10), // Cast to access .total
      completed: parseInt((rows as { completed: string }).completed, 10), // Cast to access .completed
    };
  },

  // Documents
  async addDocument(data: Omit<MilestoneDocument, 'id' | 'uploaded_at'>): Promise<MilestoneDocument> {
    const [doc] = await db<MilestoneDocument>('milestone_documents').insert(data).returning('*');
    return doc;
  },

  async getDocuments(milestoneId: string): Promise<MilestoneDocument[]> {
    const query = db<MilestoneDocument>('milestone_documents')
      .leftJoin('users', 'milestone_documents.uploaded_by', 'users.id')
      .select('milestone_documents.*', 'users.full_name as uploaded_by_name')
      .where('milestone_documents.milestone_id', milestoneId)
      .orderBy('milestone_documents.uploaded_at', 'asc');
    return query as unknown as Promise<MilestoneDocument[]>;
  },

  // Activity log
  async logActivity(data: { milestone_id: string; action: MilestoneActivity['action']; performed_by: string; notes?: string }): Promise<void> {
    await db('milestone_activity').insert({
      milestone_id: data.milestone_id,
      action: data.action,
      performed_by: data.performed_by,
      notes: data.notes || null,
    });
  },

  async getActivity(milestoneId: string): Promise<MilestoneActivity[]> {
    const query = db<MilestoneActivity>('milestone_activity')
      .leftJoin('users', 'milestone_activity.performed_by', 'users.id')
      .select('milestone_activity.*', 'users.full_name as performed_by_name')
      .where('milestone_activity.milestone_id', milestoneId)
      .orderBy('milestone_activity.performed_at', 'asc');
    return query as unknown as Promise<MilestoneActivity[]>;
  },
};