import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.table('projects', (table) => {
    table.uuid('completion_requested_by').references('id').inTable('users').onDelete('SET NULL').nullable();
    table.timestamp('completion_requested_at').nullable();
    table.text('completion_notes').nullable();
    table.text('completion_rejection_reason').nullable();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.table('projects', (table) => {
    table.dropColumn('completion_requested_by');
    table.dropColumn('completion_requested_at');
    table.dropColumn('completion_notes');
    table.dropColumn('completion_rejection_reason');
  });
}
