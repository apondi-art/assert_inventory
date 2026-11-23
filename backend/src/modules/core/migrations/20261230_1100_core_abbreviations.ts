import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE core.abbreviation (
      code        text PRIMARY KEY,
      meaning     text NOT NULL,
      created_at  timestamptz NOT NULL DEFAULT now(),
      created_by  uuid,
      updated_at  timestamptz NOT NULL DEFAULT now(),
      updated_by  uuid
    )
  `);

  await knex.raw(`
    CREATE TRIGGER trg_core_abbreviation_updated_at
    BEFORE UPDATE ON core.abbreviation
    FOR EACH ROW EXECUTE FUNCTION touch_updated_at()
  `);

  await knex.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON core.abbreviation TO iamrs_app`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TABLE IF EXISTS core.abbreviation CASCADE');
}
