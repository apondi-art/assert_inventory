
import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('departments', (table) => {
    table.jsonb('workflow_types').notNullable().defaultTo(JSON.stringify(['PROJECTS']));
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('departments', (table) => {
    table.dropColumn('workflow_types');
  });
}
