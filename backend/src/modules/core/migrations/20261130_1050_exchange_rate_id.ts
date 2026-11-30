import type { Knex } from 'knex';

/**
 * Add a surrogate UUID primary column to core.exchange_rate so that
 * import batches can store a proper uuid in imports.row.record_id.
 * The natural key (currency, rate_date) is kept as a unique constraint.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE core.exchange_rate
      ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid()
  `);
  await knex.raw(`CREATE UNIQUE INDEX ON core.exchange_rate(id)`);
  await knex.raw(`GRANT SELECT, INSERT, UPDATE ON core.exchange_rate TO iamrs_app`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE core.exchange_rate DROP COLUMN IF EXISTS id`);
}
