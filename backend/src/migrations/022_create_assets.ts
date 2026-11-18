import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Create sequence for asset number
  await knex.raw('CREATE SEQUENCE asset_number_seq;');

  // Create assets table
  await knex.schema.createTable('assets', table => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('asset_number').unique().notNullable();
    table.string('name').notNullable();
    table.enum('category', ['Land', 'Vehicle', 'Building', 'Equipment', 'Furniture', 'Other'], {
      useNative: true,
      enumName: 'asset_category',
    }).notNullable();
    table.uuid('dept_id').references('id').inTable('departments').onDelete('SET NULL').nullable();
    table.enum('condition', ['good', 'fair', 'poor', 'condemned'], {
      useNative: true,
      enumName: 'asset_condition',
    }).notNullable().defaultTo('good');
    table.enum('verification_status', ['pending', 'dept_verified', 'verified'], {
      useNative: true,
      enumName: 'asset_verification_status',
    }).notNullable().defaultTo('pending');
    table.uuid('dept_verified_by').references('id').inTable('users').onDelete('SET NULL').nullable();
    table.timestamp('dept_verified_at').nullable();
    table.uuid('admin_verified_by').references('id').inTable('users').onDelete('SET NULL').nullable();
    table.timestamp('admin_verified_at').nullable();
    table.jsonb('metadata').nullable();
    table.uuid('created_by').references('id').inTable('users').onDelete('SET NULL').nullable();
    table.timestamps(true, true);
  });

  // Create asset_documents table
  await knex.schema.createTable('asset_documents', table => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('asset_id').notNullable().references('id').inTable('assets').onDelete('CASCADE');
    table.string('document_type').notNullable();
    table.string('file_name').notNullable();
    table.string('file_path').notNullable();
    table.text('description').nullable();
    table.uuid('uploaded_by').references('id').inTable('users').onDelete('SET NULL').nullable();
    table.timestamp('uploaded_at').defaultTo(knex.fn.now());
  });

  // Create asset_condition_history table
  await knex.schema.createTable('asset_condition_history', table => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('asset_id').notNullable().references('id').inTable('assets').onDelete('CASCADE');
    table.string('from_condition').notNullable();
    table.string('to_condition').notNullable();
    table.uuid('changed_by').references('id').inTable('users').onDelete('SET NULL').nullable();
    table.text('notes').nullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
  });

  // Create asset_transfer_requests table
  await knex.schema.createTable('asset_transfer_requests', table => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('asset_id').notNullable().references('id').inTable('assets').onDelete('CASCADE');
    table.uuid('from_dept_id').references('id').inTable('departments').onDelete('SET NULL').nullable();
    table.uuid('to_dept_id').references('id').inTable('departments').onDelete('SET NULL').nullable();
    table.uuid('requested_by').references('id').inTable('users').onDelete('SET NULL').nullable();
    table.text('reason').nullable();
    table.enum('status', ['pending', 'approved', 'rejected'], {
      useNative: true,
      enumName: 'transfer_request_status',
    }).notNullable().defaultTo('pending');
    table.uuid('reviewed_by').references('id').inTable('users').onDelete('SET NULL').nullable();
    table.timestamp('reviewed_at').nullable();
    table.text('admin_notes').nullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('asset_transfer_requests');
  await knex.schema.dropTableIfExists('asset_condition_history');
  await knex.schema.dropTableIfExists('asset_documents');
  await knex.schema.dropTableIfExists('assets');
  await knex.raw('DROP SEQUENCE IF EXISTS asset_number_seq;');
  await knex.raw('DROP TYPE IF EXISTS transfer_request_status;');
  await knex.raw('DROP TYPE IF EXISTS asset_verification_status;');
  await knex.raw('DROP TYPE IF EXISTS asset_condition;');
  await knex.raw('DROP TYPE IF EXISTS asset_category;');
}
