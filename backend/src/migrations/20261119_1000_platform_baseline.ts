import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw('CREATE EXTENSION IF NOT EXISTS pgcrypto');
  await knex.raw('CREATE EXTENSION IF NOT EXISTS citext');
  await knex.raw('CREATE EXTENSION IF NOT EXISTS pg_trgm');
  // PostGIS is needed by Dev B (land polygons, GPS). Optional on hosts that lack it.
  await knex.raw(`DO $$ BEGIN CREATE EXTENSION IF NOT EXISTS postgis; EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'postgis not available: %', SQLERRM; END $$`);

  for (const s of ['core', 'iam', 'workflow', 'audit', 'notifications', 'reporting', 'imports', 'platform']) {
    await knex.raw(`CREATE SCHEMA IF NOT EXISTS ${s}`);
  }

  // Non-superuser role used by withScope() so row-level security is actually enforced.
  await knex.raw(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'iamrs_app') THEN CREATE ROLE iamrs_app NOLOGIN; END IF;
    END $$`);
  await knex.raw(`DO $$ BEGIN EXECUTE format('GRANT iamrs_app TO %I', current_user); EXCEPTION WHEN OTHERS THEN NULL; END $$`);
  for (const s of ['core', 'iam', 'workflow', 'audit', 'notifications', 'reporting', 'imports', 'platform', 'public']) {
    await knex.raw(`GRANT USAGE ON SCHEMA ${s} TO iamrs_app`);
    await knex.raw(`ALTER DEFAULT PRIVILEGES IN SCHEMA ${s} GRANT SELECT ON TABLES TO iamrs_app`);
  }

  // Session settings readers used by RLS policies.
  await knex.raw(`CREATE OR REPLACE FUNCTION app_is_county_wide() RETURNS boolean LANGUAGE sql STABLE AS
    $$ SELECT COALESCE(current_setting('app.county_wide', true), 'false') = 'true' $$`);
  await knex.raw(`CREATE OR REPLACE FUNCTION app_dept_ids() RETURNS uuid[] LANGUAGE sql STABLE AS
    $$ SELECT COALESCE(string_to_array(NULLIF(current_setting('app.dept_ids', true), ''), ',')::uuid[], '{}'::uuid[]) $$`);
  await knex.raw(`CREATE OR REPLACE FUNCTION app_store_ids() RETURNS uuid[] LANGUAGE sql STABLE AS
    $$ SELECT COALESCE(string_to_array(NULLIF(current_setting('app.store_ids', true), ''), ',')::uuid[], '{}'::uuid[]) $$`);
  await knex.raw(`CREATE OR REPLACE FUNCTION app_user_id() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT NULLIF(current_setting('app.user_id', true), '')::uuid $$`);

  // Ledgers and audit tables are insert-only: attach to any table that must never change.
  await knex.raw(`CREATE OR REPLACE FUNCTION guard_insert_only() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION '% on %.% is not allowed: records are append-only', TG_OP, TG_TABLE_SCHEMA, TG_TABLE_NAME USING ERRCODE = 'P0001'; END $$`);
  await knex.raw(`CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$`);

  // ── idempotency keys (retried mobile requests never post twice) ──
  await knex.raw(`CREATE TABLE platform.idempotency_key (
      key text NOT NULL,
      user_id uuid NOT NULL,
      method text NOT NULL,
      path text NOT NULL,
      request_hash text NOT NULL,
      status int,
      response jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, key)
    )`);

  // ── files and attachments ──
  await knex.raw(`CREATE TABLE platform.file (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      storage_key text NOT NULL UNIQUE,
      original_name text NOT NULL,
      mime text NOT NULL,
      size_bytes bigint NOT NULL,
      sha256 text NOT NULL,
      virus_status text NOT NULL DEFAULT 'skipped' CHECK (virus_status IN ('pending','clean','infected','skipped')),
      uploaded_by uuid,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
  await knex.raw(`CREATE TABLE platform.attachment (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      owner_type text NOT NULL,
      owner_id uuid NOT NULL,
      doc_type text NOT NULL,
      doc_number text,
      issued_on date,
      expires_on date,
      file_id uuid NOT NULL REFERENCES platform.file(id),
      version int NOT NULL DEFAULT 1,
      supersedes_id uuid REFERENCES platform.attachment(id),
      voided_at timestamptz,
      void_reason text,
      uploaded_by uuid,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
  await knex.raw('CREATE INDEX attachment_owner_idx ON platform.attachment (owner_type, owner_id)');
  await knex.raw('CREATE INDEX attachment_expiry_idx ON platform.attachment (expires_on) WHERE expires_on IS NOT NULL AND voided_at IS NULL');
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TABLE IF EXISTS platform.attachment, platform.file, platform.idempotency_key CASCADE');
  await knex.raw('DROP FUNCTION IF EXISTS touch_updated_at(), guard_insert_only(), app_user_id(), app_store_ids(), app_dept_ids(), app_is_county_wide() CASCADE');
}
