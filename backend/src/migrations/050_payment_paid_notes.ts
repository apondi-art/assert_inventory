import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE project_payments ADD COLUMN IF NOT EXISTS paid_notes TEXT`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE project_payments DROP COLUMN IF EXISTS paid_notes`);
}
