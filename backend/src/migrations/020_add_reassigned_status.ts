
import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Add 'reassigned' to the complaint status enum
  await knex.raw(`
    ALTER TYPE complaint_status ADD VALUE IF NOT EXISTS 'reassigned';
  `);
}

export async function down(_knex: Knex): Promise<void> {
  // Note: Cannot remove enum values in PostgreSQL
  // This is a one-way migration
}
