import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Add assigned_reviewer_id for dept head to assign officer to review
  await knex.schema.alterTable('requisitions', (table) => {
    table.uuid('assigned_reviewer_id').nullable().references('id').inTable('users');
    table.timestamp('assigned_reviewer_at').nullable();
    table.uuid('assigned_reviewer_by').nullable().references('id').inTable('users');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('requisitions', (table) => {
    table.dropColumn('assigned_reviewer_id');
    table.dropColumn('assigned_reviewer_at');
    table.dropColumn('assigned_reviewer_by');
  });
}
