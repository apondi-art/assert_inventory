import type { Knex } from 'knex';

/**
 * Source of funds on WIP projects and on each cost line. A cost line without
 * its own source is funded by the project's source, so a co-funded project
 * (e.g. county + development partner) can be split per certificate.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE projects.wip_project
      ADD COLUMN IF NOT EXISTS source_of_funds_id uuid REFERENCES core.code_value(id)
  `);
  await knex.raw(`
    ALTER TABLE projects.wip_cost
      ADD COLUMN IF NOT EXISTS source_of_funds_id uuid REFERENCES core.code_value(id)
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('ALTER TABLE projects.wip_cost DROP COLUMN IF EXISTS source_of_funds_id');
  await knex.raw('ALTER TABLE projects.wip_project DROP COLUMN IF EXISTS source_of_funds_id');
}
