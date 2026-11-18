import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Create staff_deletion_log table for audit trail
  await knex.schema.createTable('staff_deletion_log', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('staff_id').notNullable();
    table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    table.string('user_email').notNullable();
    table.string('user_full_name').notNullable();
    table.uuid('department_id').references('id').inTable('departments').onDelete('SET NULL');
    table.uuid('deleted_by').references('id').inTable('users').onDelete('SET NULL');
    table.timestamp('deleted_at').defaultTo(knex.fn.now());
    table.text('deletion_reason').nullable();
  });

  // Add index for faster lookups
  await knex.raw('CREATE INDEX idx_staff_deletion_log_user_id ON staff_deletion_log(user_id)');
  await knex.raw('CREATE INDEX idx_staff_deletion_log_deleted_at ON staff_deletion_log(deleted_at)');
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('staff_deletion_log');
}
