import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw('CREATE SCHEMA IF NOT EXISTS projects');

  await knex.raw(`
    CREATE TABLE projects.wip_project (
      id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no                   text,
      state                    text NOT NULL DEFAULT 'draft'
                               CHECK (state IN ('draft','submitted','in_approval','approved','active','stalled','capitalised','written_off','cancelled','returned','rejected')),
      name                     text NOT NULL,
      description              text,
      project_type             text NOT NULL
                               CHECK (project_type IN ('road','building','borehole','bridge','other')),
      owner_unit_id            uuid REFERENCES core.org_unit(id),
      contractor_name          text,
      contractor_ref           text,
      contract_ref             text,
      contract_amount          numeric(18,2) NOT NULL DEFAULT 0,
      start_date               date,
      expected_completion_date date,
      physical_progress_pct    numeric(5,2) NOT NULL DEFAULT 0
                               CHECK (physical_progress_pct BETWEEN 0 AND 100),
      last_progress_update     date,
      wip_balance              numeric(18,2) NOT NULL DEFAULT 0,
      workflow_instance_id     uuid,
      post_error               text,
      notes                    text,
      created_at               timestamptz NOT NULL DEFAULT now(),
      created_by               uuid,
      updated_at               timestamptz NOT NULL DEFAULT now(),
      updated_by               uuid,
      row_version              int  NOT NULL DEFAULT 1
    )
  `);

  await knex.raw(`CREATE INDEX ON projects.wip_project(state)`);
  await knex.raw(`CREATE INDEX ON projects.wip_project(owner_unit_id)`);

  await knex.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON projects.wip_project TO iamrs_app`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP SCHEMA IF EXISTS projects CASCADE');
}
