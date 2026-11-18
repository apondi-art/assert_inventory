import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE project_payments ADD COLUMN IF NOT EXISTS confirmation_notes TEXT`);
  await knex.raw(`ALTER TABLE project_payments ADD COLUMN IF NOT EXISTS approval_notes TEXT`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE project_payments DROP COLUMN IF EXISTS confirmation_notes`);
  await knex.raw(`ALTER TABLE project_payments DROP COLUMN IF EXISTS approval_notes`);
}
