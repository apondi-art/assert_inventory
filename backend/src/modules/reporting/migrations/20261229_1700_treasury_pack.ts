import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`CREATE TABLE reporting.treasury_pack (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    pack_no text UNIQUE NOT NULL,
    period_label text NOT NULL,
    financial_year text NOT NULL,
    scope text NOT NULL DEFAULT 'county',
    department_id uuid REFERENCES core.org_unit(id),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','generating','ready','failed')),
    register_count int,
    file_id uuid REFERENCES platform.file(id),
    error text,
    generated_by uuid NOT NULL,
    generated_at timestamptz NOT NULL DEFAULT now()
  )`);
  await knex.raw(`CREATE INDEX treasury_pack_status_idx ON reporting.treasury_pack (status)`);
  await knex.raw(`GRANT SELECT, INSERT, UPDATE ON reporting.treasury_pack TO iamrs_app`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TABLE IF EXISTS reporting.treasury_pack CASCADE');
}
