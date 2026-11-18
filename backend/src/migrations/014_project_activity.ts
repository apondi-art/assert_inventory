import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('project_activity', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('project_id').notNullable().references('id').inTable('projects').onDelete('CASCADE');
    table.string('action', 100).notNullable(); // e.g., 'status_change', 'document_upload', 'milestone_complete'
    table.string('from_status', 50).nullable();
    table.string('to_status', 50).nullable();
    table.text('description').nullable();
    table.uuid('performed_by').notNullable().references('id').inTable('users').onDelete('CASCADE');
    table.jsonb('details').nullable(); // for extra metadata
    table.timestamp('created_at').defaultTo(knex.fn.now());
  });

  await knex.raw('CREATE INDEX idx_project_activity_project_id ON project_activity(project_id)');
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('project_activity');
}
