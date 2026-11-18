import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Create user_activation_log table
  await knex.schema.createTable('user_activation_log', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    table.boolean('is_active').notNullable();
    table.uuid('performed_by').nullable().references('id').inTable('users');
    table.timestamp('performed_at').defaultTo(knex.fn.now());
    table.text('reason');
  });

  // Create indexes
  await knex.schema.alterTable('user_activation_log', (table) => {
    table.index(['user_id'], 'idx_user_activation_log_user_id');
    table.index(['performed_at'], 'idx_user_activation_log_performed_at');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('user_activation_log');
}
