import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Add details column to complaint_activity table
  await knex.schema.alterTable('complaint_activity', table => {
    table.jsonb('details').nullable();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('complaint_activity', table => {
    table.dropColumn('details');
  });
}