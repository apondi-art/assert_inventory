import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  const hasTable = await knex.schema.hasTable('asset_transfer_requests');
  
  if (hasTable) {
    // Add awaiting_acceptance to the transfer status enum
    await knex.raw("ALTER TYPE transfer_request_status ADD VALUE IF NOT EXISTS 'awaiting_acceptance'");

    // Add accepted_by and accepted_at to track receiving dept head's acceptance
    await knex.schema.alterTable('asset_transfer_requests', table => {
      table.uuid('accepted_by').nullable().references('id').inTable('users').onDelete('SET NULL');
      table.timestamp('accepted_at').nullable();
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  const exists = await knex.schema.hasTable('asset_transfer_requests');
  if (exists) {
    await knex.schema.alterTable('asset_transfer_requests', table => {
      table.dropColumn('accepted_by');
      table.dropColumn('accepted_at');
    });
  }
  // Note: PostgreSQL does not support removing enum values
}
