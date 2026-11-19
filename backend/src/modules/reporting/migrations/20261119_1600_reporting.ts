import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`CREATE TABLE reporting.saved_view (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      dataset text NOT NULL,
      name text NOT NULL,
      owner_id uuid NOT NULL,
      visibility text NOT NULL DEFAULT 'personal' CHECK (visibility IN ('personal','department','county')),
      department_id uuid,
      definition jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      row_version int NOT NULL DEFAULT 1
    )`);
  await knex.raw(`CREATE INDEX saved_view_dataset_idx ON reporting.saved_view (dataset, visibility)`);

  await knex.raw(`CREATE TABLE reporting.export_job (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL,
      dataset text NOT NULL,
      query jsonb NOT NULL,
      format text NOT NULL CHECK (format IN ('csv','xlsx','pdf','treasury_xlsx')),
      status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','failed','expired')),
      row_count int,
      file_id uuid REFERENCES platform.file(id),
      error text,
      expires_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      finished_at timestamptz
    )`);
  await knex.raw(`CREATE INDEX export_job_user_idx ON reporting.export_job (user_id, created_at DESC)`);

  // Every export is logged (who, what, filters, rows, format, when).
  await knex.raw(`CREATE TABLE reporting.export_log (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL,
      dataset text NOT NULL,
      filters jsonb,
      row_count int NOT NULL,
      format text NOT NULL,
      background boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
  await knex.raw(`CREATE TRIGGER export_log_no_update BEFORE UPDATE OR DELETE ON reporting.export_log FOR EACH ROW EXECUTE FUNCTION guard_insert_only()`);

  // Treasury master templates (exact layout of the County workbook sheets).
  await knex.raw(`CREATE TABLE reporting.treasury_template (
      register_code text PRIMARY KEY,
      sheet_title text NOT NULL,
      file_id uuid REFERENCES platform.file(id),
      layout jsonb NOT NULL DEFAULT '{}'::jsonb,
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TABLE IF EXISTS reporting.treasury_template, reporting.export_log, reporting.export_job, reporting.saved_view CASCADE');
}
