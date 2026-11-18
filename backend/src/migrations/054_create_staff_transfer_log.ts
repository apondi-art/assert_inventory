import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Create staff_transfer_log table
  await knex.schema.createTable('staff_transfer_log', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('staff_id').notNullable();
    table.uuid('user_id').notNullable().references('id').inTable('users');
    table.uuid('from_department_id').nullable().references('id').inTable('departments');
    table.uuid('to_department_id').notNullable().references('id').inTable('departments');
    table.jsonb('old_roles').nullable();
    table.jsonb('new_roles').nullable();
    table.uuid('performed_by').nullable().references('id').inTable('users');
    table.timestamp('transferred_at').defaultTo(knex.fn.now());
  });

  // Create indexes
  await knex.schema.alterTable('staff_transfer_log', (table) => {
    table.index(['user_id'], 'idx_staff_transfer_log_user_id');
    table.index(['transferred_at'], 'idx_staff_transfer_log_transferred_at');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('staff_transfer_log');
}
