import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE projects.wip_project
      ADD COLUMN IF NOT EXISTS location              text,
      ADD COLUMN IF NOT EXISTS next_year_commitments numeric(18,2),
      ADD COLUMN IF NOT EXISTS class_transferred_to  text
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE projects.wip_project
      DROP COLUMN IF EXISTS location,
      DROP COLUMN IF EXISTS next_year_commitments,
      DROP COLUMN IF EXISTS class_transferred_to
  `);
}
