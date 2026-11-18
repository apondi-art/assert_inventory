import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.table('projects', (table) => {
    table.text('closure_reason').nullable();
  });

  await knex.schema.table('project_documents', (table) => {
    table.text('description').nullable();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.table('projects', (table) => {
    table.dropColumn('closure_reason');
  });

  await knex.schema.table('project_documents', (table) => {
    table.dropColumn('description');
  });
}
