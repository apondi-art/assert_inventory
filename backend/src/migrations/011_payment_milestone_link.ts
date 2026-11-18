import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('project_payments', (table) => {
    table.uuid('milestone_id').nullable().references('id').inTable('project_milestones').onDelete('SET NULL');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('project_payments', (table) => {
    table.dropColumn('milestone_id');
  });
}
