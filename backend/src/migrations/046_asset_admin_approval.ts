import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Add admin_approved status to asset_transaction_status enum
  await knex.raw(`ALTER TYPE asset_transaction_status ADD VALUE IF NOT EXISTS 'admin_approved'`);

  // Add admin approval tracking columns
  await knex.schema.alterTable('asset_transactions', (table) => {
    table.uuid('admin_approved_by').nullable().references('id').inTable('users');
    table.timestamp('admin_approved_at', { useTz: true }).nullable();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('asset_transactions', (table) => {
    table.dropColumn('admin_approved_by');
    table.dropColumn('admin_approved_at');
  });
  // Note: PostgreSQL does not support removing enum values easily
}
