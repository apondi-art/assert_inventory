import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE finance.imprest
      ADD COLUMN IF NOT EXISTS warrant_no  text,
      ADD COLUMN IF NOT EXISTS currency    text NOT NULL DEFAULT 'KES'
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE finance.imprest
      DROP COLUMN IF EXISTS warrant_no,
      DROP COLUMN IF EXISTS currency
  `);
}
