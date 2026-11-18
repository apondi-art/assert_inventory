import db from '../config/db.config.js';

export interface ComplaintCategory {
  id: string;
  name: string;
  description?: string;
  is_active: boolean;
  display_order: number;
  created_at: Date;
}

export interface CreateComplaintCategoryInput {
  name: string;
  description?: string;
  is_active?: boolean;
  display_order?: number;
}

export const ComplaintCategoryModel = {
  async findById(id: string): Promise<ComplaintCategory | undefined> {
    return db('complaint_categories').where({ id }).first();
  },

  async findByName(name: string): Promise<ComplaintCategory | undefined> {
    return db('complaint_categories').whereRaw('LOWER(name) = ?', [name.toLowerCase()]).first();
  },

  async findAll(): Promise<ComplaintCategory[]> {
    return db('complaint_categories')
      .where({ is_active: true })
      .orderBy('display_order', 'asc');
  },

  async findAllIncludingInactive(): Promise<ComplaintCategory[]> {
    return db('complaint_categories').orderBy('display_order', 'asc');
  },

  async create(input: CreateComplaintCategoryInput): Promise<ComplaintCategory> {
    const [category] = await db('complaint_categories')
      .insert({
        name: input.name,
        description: input.description,
        is_active: input.is_active ?? true,
        display_order: input.display_order ?? 0,
      })
      .returning('*');
    return category;
  },

  async update(id: string, updates: Partial<ComplaintCategory>): Promise<ComplaintCategory | undefined> {
    const [category] = await db('complaint_categories')
      .where({ id })
      .update({
        ...updates,
        updated_at: db.fn.now(),
      })
      .returning('*');
    return category;
  },

  async delete(id: string): Promise<boolean> {
    const deleted = await db('complaint_categories').where({ id }).del();
    return deleted > 0;
  },

  async deactivate(id: string): Promise<ComplaintCategory | undefined> {
    return this.update(id, { is_active: false });
  },
};
