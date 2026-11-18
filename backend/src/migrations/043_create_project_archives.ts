import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('project_archives', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('original_project_id').notNullable();
    table.jsonb('project_data').notNullable();
    table.timestamp('archived_at').defaultTo(knex.fn.now());
    table.uuid('archived_by').references('id').inTable('users');
    table.index(['original_project_id']);
    table.index(['archived_at']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('project_archives');
}
