import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE projects.wip_cost (
      id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no               text,
      state                text NOT NULL DEFAULT 'draft'
                           CHECK (state IN ('draft','submitted','in_approval','approved','posted','returned','rejected','cancelled')),
      project_id           uuid NOT NULL REFERENCES projects.wip_project(id),
      certificate_no       text,
      cost_date            date NOT NULL DEFAULT current_date,
      amount               numeric(18,2) NOT NULL CHECK (amount > 0),
      description          text NOT NULL,
      workflow_instance_id uuid,
      post_error           text,
      notes                text,
      created_at           timestamptz NOT NULL DEFAULT now(),
      created_by           uuid,
      updated_at           timestamptz NOT NULL DEFAULT now(),
      updated_by           uuid,
      row_version          int  NOT NULL DEFAULT 1
    )
  `);

  await knex.raw(`CREATE INDEX ON projects.wip_cost(project_id)`);
  await knex.raw(`CREATE INDEX ON projects.wip_cost(state)`);

  await knex.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON projects.wip_cost TO iamrs_app`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TABLE IF EXISTS projects.wip_cost');
}
