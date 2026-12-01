import type { Knex } from 'knex';

/**
 * Downloads are requested, approved and then collected (issue #38). `export_request` is the request;
 * `download_rule` holds the exceptions that release a request without approval. The older
 * `export_job` table is left in place as history.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`CREATE TABLE reporting.download_rule (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name text NOT NULL,
      reason text NOT NULL,
      -- an empty list means "any"
      roles text[] NOT NULL DEFAULT '{}',
      users uuid[] NOT NULL DEFAULT '{}',
      departments uuid[] NOT NULL DEFAULT '{}',
      datasets text[] NOT NULL DEFAULT '{}',
      modules text[] NOT NULL DEFAULT '{}',
      formats text[] NOT NULL DEFAULT '{}',
      max_rows int CHECK (max_rows > 0),
      include_personal_data boolean NOT NULL DEFAULT false,
      starts_on date,
      ends_on date,
      active boolean NOT NULL DEFAULT true,
      created_by uuid,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_by uuid,
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);

  await knex.raw(`CREATE TABLE reporting.export_request (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      request_no text,
      user_id uuid NOT NULL,
      department_id uuid,
      dataset text NOT NULL,
      query jsonb NOT NULL,
      format text NOT NULL CHECK (format IN ('csv','xlsx','pdf')),
      -- PDF page; null for the other formats
      orientation text CHECK (orientation IN ('portrait','landscape')),
      purpose text NOT NULL,
      row_count int NOT NULL,
      personal_data boolean NOT NULL DEFAULT false,
      status text NOT NULL DEFAULT 'preparing'
        CHECK (status IN ('preparing','in_approval','ready','returned','rejected','cancelled','failed','expired')),
      rule_id uuid REFERENCES reporting.download_rule(id),
      rule_name text,
      decision_note text,
      file_id uuid REFERENCES platform.file(id),
      file_name text,
      error text,
      expires_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
  await knex.raw(`CREATE INDEX export_request_user_idx ON reporting.export_request (user_id, created_at DESC)`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TABLE IF EXISTS reporting.export_request, reporting.download_rule CASCADE');
}
