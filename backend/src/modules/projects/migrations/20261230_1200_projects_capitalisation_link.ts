import type { Knex } from 'knex';

/** Record which capitalisation (CAP) a WIP project was capitalised through. */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE projects.wip_project
      ADD COLUMN IF NOT EXISTS capitalisation_id uuid REFERENCES assets.capitalisation(id)
  `);
  // One capitalisation closes at most one project.
  await knex.raw(`
    CREATE UNIQUE INDEX IF NOT EXISTS wip_project_capitalisation_uq
      ON projects.wip_project (capitalisation_id) WHERE capitalisation_id IS NOT NULL
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP INDEX IF EXISTS projects.wip_project_capitalisation_uq');
  await knex.raw('ALTER TABLE projects.wip_project DROP COLUMN IF EXISTS capitalisation_id');
}
