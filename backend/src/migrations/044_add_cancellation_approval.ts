import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('projects', (table) => {
    table.uuid('cancellation_requested_by').nullable().references('id').inTable('users');
    table.timestamp('cancellation_requested_at').nullable();
    table.text('cancellation_reason').nullable();
    table.uuid('cancellation_approved_by').nullable().references('id').inTable('users');
    table.timestamp('cancellation_approved_at').nullable();
    table.text('cancellation_rejection_reason').nullable();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('projects', (table) => {
    table.dropColumn('cancellation_requested_by');
    table.dropColumn('cancellation_requested_at');
    table.dropColumn('cancellation_reason');
    table.dropColumn('cancellation_approved_by');
    table.dropColumn('cancellation_approved_at');
    table.dropColumn('cancellation_rejection_reason');
  });
}
