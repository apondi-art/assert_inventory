import type { Knex } from 'knex';

/** Source of funds on a capitalisation line, carried onto the asset it creates. */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE assets.capitalisation_line
      ADD COLUMN IF NOT EXISTS source_of_funds_id uuid REFERENCES core.code_value(id)
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('ALTER TABLE assets.capitalisation_line DROP COLUMN IF EXISTS source_of_funds_id');
}
