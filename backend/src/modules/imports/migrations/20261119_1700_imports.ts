import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`CREATE TABLE imports.batch (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      batch_no text,
      user_id uuid NOT NULL,
      department_id uuid,
      status text NOT NULL DEFAULT 'uploaded' CHECK (status IN ('uploaded','mapped','validating','validated','committing','committed','cancelled','failed')),
      commit_mode text NOT NULL DEFAULT 'all_or_nothing' CHECK (commit_mode IN ('all_or_nothing','per_sheet')),
      summary jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      committed_at timestamptz,
      cancelled_at timestamptz,
      row_version int NOT NULL DEFAULT 1
    )`);
  await knex.raw(`CREATE TABLE imports.file (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      batch_id uuid NOT NULL REFERENCES imports.batch(id) ON DELETE CASCADE,
      file_id uuid NOT NULL REFERENCES platform.file(id),
      name text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
  await knex.raw(`CREATE TABLE imports.sheet (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      batch_id uuid NOT NULL REFERENCES imports.batch(id) ON DELETE CASCADE,
      import_file_id uuid NOT NULL REFERENCES imports.file(id) ON DELETE CASCADE,
      sheet_name text NOT NULL,
      register_code text,
      suggested_register text,
      header_row int,
      headers jsonb NOT NULL DEFAULT '[]'::jsonb,
      mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
      skipped boolean NOT NULL DEFAULT false,
      rows_read int NOT NULL DEFAULT 0,
      rows_valid int NOT NULL DEFAULT 0,
      rows_warning int NOT NULL DEFAULT 0,
      rows_error int NOT NULL DEFAULT 0,
      status text NOT NULL DEFAULT 'read' CHECK (status IN ('read','mapped','validated','committed','failed')),
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
  await knex.raw(`CREATE TABLE imports.row (
      sheet_id uuid NOT NULL REFERENCES imports.sheet(id) ON DELETE CASCADE,
      row_no int NOT NULL,
      data jsonb NOT NULL,
      status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','valid','warning','error','committed')),
      record_id uuid,
      PRIMARY KEY (sheet_id, row_no)
    )`);
  await knex.raw(`CREATE TABLE imports.row_issue (
      id bigserial PRIMARY KEY,
      sheet_id uuid NOT NULL REFERENCES imports.sheet(id) ON DELETE CASCADE,
      row_no int NOT NULL,
      col_name text,
      severity text NOT NULL CHECK (severity IN ('error','warning')),
      message text NOT NULL
    )`);
  await knex.raw(`CREATE INDEX row_issue_sheet_idx ON imports.row_issue (sheet_id, row_no)`);
  await knex.raw(`CREATE TABLE imports.saved_mapping (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL,
      register_code text NOT NULL,
      name text NOT NULL,
      mapping jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (user_id, register_code, name)
    )`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TABLE IF EXISTS imports.saved_mapping, imports.row_issue, imports.row, imports.sheet, imports.file, imports.batch CASCADE');
}
