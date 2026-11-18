import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // 1. Add 'cancelled' to transaction status enum
  await knex.raw("ALTER TYPE asset_transaction_status ADD VALUE IF NOT EXISTS 'cancelled'");

  // 2. Create asset_activity table for unified logging
  await knex.schema.createTable('asset_activity', table => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('asset_id').notNullable().references('id').inTable('assets').onDelete('CASCADE');
    table.string('action').notNullable(); // 'registration', 'verification', 'transaction', 'document_upload'
    table.text('description').nullable();
    table.uuid('performed_by').references('id').inTable('users').onDelete('SET NULL');
    table.jsonb('details').nullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
  });

  // 3. Migrate existing data into activity (Optional but good for consistency)
  // We can seed initial registration entries from assets.created_at
  await knex.raw(`
    INSERT INTO asset_activity (asset_id, action, description, performed_by, created_at)
    SELECT id, 'registration', 'Asset registered in system', created_by, created_at
    FROM assets
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('asset_activity');
  // Note: PostgreSQL does not support removing enum values easily
}
