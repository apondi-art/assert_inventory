import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Add needs_reassignment status to complaint_status enum
  await knex.raw("ALTER TYPE complaint_status ADD VALUE IF NOT EXISTS 'needs_reassignment'");
}

export async function down(_knex: Knex): Promise<void> {
  // Note: PostgreSQL does not support removing enum values
  console.log('Skipping down migration - cannot remove enum values in PostgreSQL');
}
