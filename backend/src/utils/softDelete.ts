import db from '../config/db.config.js';
import { Knex } from 'knex';

export interface SoftDeleteOptions {
  table: string;
  id: string;
  userId: string;
  entityType: string;
  originalData?: Record<string, unknown>;
  reason?: string;
}

export interface RestoreOptions {
  table: string;
  id: string;
  userId: string;
  entityType: string;
}

export const SoftDeleteUtility = {
  async softDelete(options: SoftDeleteOptions): Promise<void> {
    const { table, id, userId, entityType, originalData, reason } = options;

    await db.transaction(async (trx) => {
      await trx(table)
        .where({ id })
        .update({
          deleted_at: new Date(),
          deleted_by: userId,
        });

      await trx('deleted_items').insert({
        entity_type: entityType,
        entity_id: id,
        deleted_by: userId,
        original_data: originalData ? JSON.stringify(originalData) : null,
        deletion_reason: reason || null,
        deleted_at: new Date(),
      });
    });
  },

  async restore(options: RestoreOptions): Promise<void> {
    const { table, id, entityType } = options;

    await db.transaction(async (trx) => {
      await trx(table)
        .where({ id })
        .update({
          deleted_at: null,
          deleted_by: null,
        });

      await trx('deleted_items')
        .where({ entity_type: entityType, entity_id: id })
        .delete();
    });
  },

  async getDeletedItems(entityType?: string): Promise<Record<string, unknown>[]> {
    let query = db('deleted_items').select('*').orderBy('deleted_at', 'desc');
    
    if (entityType) {
      query = query.where('entity_type', entityType);
    }
    
    return query;
  },

  async getDeleteHistory(entityType: string, entityId: string): Promise<Record<string, unknown>[]> {
    return db('deleted_items')
      .where({ entity_type: entityType, entity_id: entityId })
      .orderBy('deleted_at', 'desc');
  },

  async permanentDelete(options: SoftDeleteOptions): Promise<void> {
    const { table, id, entityType } = options;

    await db.transaction(async (trx) => {
      await trx(table).where({ id }).delete();
      
      await trx('deleted_items')
        .where({ entity_type: entityType, entity_id: id })
        .delete();
    });
  },
};

export const QueryHelper = {
  excludeDeleted(table: string): Knex.QueryBuilder {
    return db(table).whereNull('deleted_at');
  },

  includeDeleted(table: string): Knex.QueryBuilder {
    return db(table);
  },

  onlyDeleted(table: string): Knex.QueryBuilder {
    return db(table).whereNotNull('deleted_at');
  },
};

