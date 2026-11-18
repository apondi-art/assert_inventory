import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Main entities - add deleted_at and deleted_by
  await knex.schema.alterTable('requisitions', table => {
    table.timestamp('deleted_at').nullable();
    table.uuid('deleted_by').nullable().references('id').inTable('users').onDelete('SET NULL');
  });

  await knex.schema.alterTable('projects', table => {
    table.timestamp('deleted_at').nullable();
    table.uuid('deleted_by').nullable().references('id').inTable('users').onDelete('SET NULL');
  });

  await knex.schema.alterTable('assets', table => {
    table.timestamp('deleted_at').nullable();
    table.uuid('deleted_by').nullable().references('id').inTable('users').onDelete('SET NULL');
  });

  await knex.schema.alterTable('complaints', table => {
    table.timestamp('deleted_at').nullable();
    table.uuid('deleted_by').nullable().references('id').inTable('users').onDelete('SET NULL');
  });

  // Child tables - documents and attachments
  await knex.schema.alterTable('project_documents', table => {
    table.timestamp('deleted_at').nullable();
  });

  await knex.schema.alterTable('asset_documents', table => {
    table.timestamp('deleted_at').nullable();
  });

  await knex.schema.alterTable('complaint_attachments', table => {
    table.timestamp('deleted_at').nullable();
  });

  await knex.schema.alterTable('project_payments', table => {
    table.timestamp('deleted_at').nullable();
    table.uuid('deleted_by').nullable().references('id').inTable('users').onDelete('SET NULL');
  });

  await knex.schema.alterTable('project_milestones', table => {
    table.timestamp('deleted_at').nullable();
    table.uuid('deleted_by').nullable().references('id').inTable('users').onDelete('SET NULL');
  });

  // Create deleted_items audit table for tracking all deletions
  await knex.schema.createTable('deleted_items', table => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('entity_type').notNullable(); // 'requisition', 'project', 'asset', 'complaint', 'document', etc.
    table.uuid('entity_id').notNullable();
    table.uuid('deleted_by').nullable().references('id').inTable('users').onDelete('SET NULL');
    table.text('original_data').nullable(); // JSON string of original data
    table.string('deletion_reason').nullable();
    table.timestamp('deleted_at').defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  // Drop audit table first
  await knex.schema.dropTableIfExists('deleted_items');

  // Remove columns from child tables
  await knex.schema.alterTable('project_milestones', table => {
    table.dropColumn('deleted_at');
    table.dropColumn('deleted_by');
  });

  await knex.schema.alterTable('project_payments', table => {
    table.dropColumn('deleted_at');
    table.dropColumn('deleted_by');
  });

  await knex.schema.alterTable('complaint_attachments', table => {
    table.dropColumn('deleted_at');
  });

  await knex.schema.alterTable('asset_documents', table => {
    table.dropColumn('deleted_at');
  });

  await knex.schema.alterTable('project_documents', table => {
    table.dropColumn('deleted_at');
  });

  // Remove columns from main entities
  await knex.schema.alterTable('complaints', table => {
    table.dropColumn('deleted_at');
    table.dropColumn('deleted_by');
  });

  await knex.schema.alterTable('assets', table => {
    table.dropColumn('deleted_at');
    table.dropColumn('deleted_by');
  });

  await knex.schema.alterTable('projects', table => {
    table.dropColumn('deleted_at');
    table.dropColumn('deleted_by');
  });

  await knex.schema.alterTable('requisitions', table => {
    table.dropColumn('deleted_at');
    table.dropColumn('deleted_by');
  });
}
