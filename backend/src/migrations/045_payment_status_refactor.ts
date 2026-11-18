import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Replace the payment status CHECK constraint with expanded values
  await knex.raw(`
    ALTER TABLE project_payments
    DROP CONSTRAINT IF EXISTS payment_status_check
  `);
  await knex.raw(`
    ALTER TABLE project_payments
    ADD CONSTRAINT payment_status_check
    CHECK (status IN ('pending', 'confirmed', 'approved', 'awaiting_payment', 'paid', 'cancelled'))
  `);

  // Add confirmation and approval tracking columns
  await knex.schema.alterTable('project_payments', (table) => {
    table.uuid('confirmed_by').nullable().references('id').inTable('users');
    table.timestamp('confirmed_at', { useTz: true }).nullable();
    table.uuid('admin_approved_by').nullable().references('id').inTable('users');
    table.timestamp('admin_approved_at', { useTz: true }).nullable();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('project_payments', (table) => {
    table.dropColumn('confirmed_by');
    table.dropColumn('confirmed_at');
    table.dropColumn('admin_approved_by');
    table.dropColumn('admin_approved_at');
  });
  await knex.raw(`
    ALTER TABLE project_payments
    DROP CONSTRAINT IF EXISTS payment_status_check
  `);
  await knex.raw(`
    ALTER TABLE project_payments
    ADD CONSTRAINT payment_status_check
    CHECK (status IN ('pending', 'paid', 'cancelled'))
  `);
}
