import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Add new columns to project_milestones
  await knex.schema.alterTable('project_milestones', (table) => {
    table.uuid('assigned_to').nullable().references('id').inTable('users').onDelete('SET NULL');
    table.uuid('started_by').nullable().references('id').inTable('users').onDelete('SET NULL');
    table.timestamp('started_at').nullable();
  });

  // Documents attached at any stage of a milestone
  await knex.schema.createTable('milestone_documents', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('milestone_id').notNullable().references('id').inTable('project_milestones').onDelete('CASCADE');
    table.enum('stage', ['creation', 'start', 'completion']).notNullable();
    table.string('file_name').notNullable();
    table.string('file_path').notNullable();
    table.uuid('uploaded_by').nullable().references('id').inTable('users').onDelete('SET NULL');
    table.timestamp('uploaded_at').defaultTo(knex.fn.now());
    // joined
  });

  // Audit log for milestone actions
  await knex.schema.createTable('milestone_activity', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('milestone_id').notNullable().references('id').inTable('project_milestones').onDelete('CASCADE');
    table.enum('action', ['created', 'assigned', 'started', 'completed', 'updated']).notNullable();
    table.uuid('performed_by').nullable().references('id').inTable('users').onDelete('SET NULL');
    table.timestamp('performed_at').defaultTo(knex.fn.now());
    table.text('notes').nullable();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('milestone_activity');
  await knex.schema.dropTableIfExists('milestone_documents');
  await knex.schema.alterTable('project_milestones', (table) => {
    table.dropColumn('assigned_to');
    table.dropColumn('started_by');
    table.dropColumn('started_at');
  });
}
