import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Add in_progress status to asset_transaction_status enum
  await knex.raw(`ALTER TYPE asset_transaction_status ADD VALUE IF NOT EXISTS 'in_progress'`);

  // Add closed_by and closed_at columns to asset_transactions
  await knex.schema.alterTable('asset_transactions', (table) => {
    table.uuid('closed_by').nullable().references('id').inTable('users');
    table.timestamp('closed_at', { useTz: true }).nullable();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('asset_transactions', (table) => {
    table.dropColumn('closed_by');
    table.dropColumn('closed_at');
  });
  // Note: PostgreSQL does not support removing enum values easily
}
