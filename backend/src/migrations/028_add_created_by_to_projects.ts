import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('projects', table => {
    table.uuid('created_by').nullable().references('id').inTable('users').onDelete('SET NULL');
  });

  // Make requisition_id unique (or at least check in code)
  // Let's not make it unique in DB yet to allow existing data, but we will check it in code.
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('projects', table => {
    table.dropColumn('created_by');
  });
}
