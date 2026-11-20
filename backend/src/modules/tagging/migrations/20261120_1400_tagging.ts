import type { Knex } from 'knex';

const audit = `created_at timestamptz NOT NULL DEFAULT now(), created_by uuid, updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid, row_version int NOT NULL DEFAULT 1`;
const DOC_STATES = `'draft','submitted','in_approval','approved','posted','returned','rejected','cancelled','reversed'`;

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`CREATE SCHEMA IF NOT EXISTS tagging`);

  // ── asset tags ────────────────────────────────────────────────────────────
  // One active tag per asset at a time; old ones are voided, never deleted.
  await knex.raw(`CREATE TABLE tagging.asset_tag (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      asset_id uuid NOT NULL REFERENCES assets.asset(id),
      tag_code text NOT NULL UNIQUE,     -- e.g. KSM-MV-2026-000123
      qr_data text NOT NULL,             -- the JSON payload encoded in the QR (asset_no, url)
      label_format text NOT NULL DEFAULT 'thermal_50x25',
      status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','voided')),
      tag_request_id uuid,               -- the TAG document that created this tag
      issued_at timestamptz NOT NULL DEFAULT now(),
      issued_by uuid,
      voided_at timestamptz,
      voided_by uuid,
      void_reason text
  )`);
  await knex.raw(`CREATE UNIQUE INDEX asset_tag_active ON tagging.asset_tag (asset_id) WHERE status = 'active'`);
  await knex.raw(`CREATE INDEX asset_tag_code_trgm ON tagging.asset_tag USING gin (tag_code gin_trgm_ops)`);

  // ── tag request documents (TAG) ───────────────────────────────────────────
  await knex.raw(`CREATE TABLE tagging.tag_request (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no text,
      state text NOT NULL DEFAULT 'draft' CHECK (state IN (${DOC_STATES})),
      asset_id uuid NOT NULL REFERENCES assets.asset(id),
      is_replacement boolean NOT NULL DEFAULT false,
      replace_reason text,            -- damage | loss | worn
      workflow_instance_id uuid,
      post_error text,
      ${audit}
  )`);
  await knex.raw(`CREATE INDEX tag_req_asset_idx ON tagging.tag_request (asset_id)`);
  await knex.raw(`CREATE INDEX tag_req_state_idx ON tagging.tag_request (state) WHERE state IN ('draft','submitted','in_approval','approved')`);
  await knex.raw(`CREATE TRIGGER tag_req_touch BEFORE UPDATE ON tagging.tag_request FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── physical verification events ──────────────────────────────────────────
  // Field officers verify assets on a schedule; each scan produces a row here.
  await knex.raw(`CREATE TABLE tagging.verification (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      asset_id uuid NOT NULL REFERENCES assets.asset(id),
      verified_at timestamptz NOT NULL DEFAULT now(),
      verified_by uuid NOT NULL,
      location_found_id uuid REFERENCES core.org_unit(id),  -- where the asset was physically found
      condition_id uuid REFERENCES core.code_value(id),
      verification_cycle text NOT NULL DEFAULT 'annual' CHECK (verification_cycle IN ('annual','quarterly')),
      result text NOT NULL CHECK (result IN ('found','not_found','fault_reported')),
      fault_description text,
      notes text,
      -- GPS coordinates (PostGIS optional)
      gps_lat double precision,
      gps_lng double precision,
      photo_file_ids uuid[] NOT NULL DEFAULT '{}'
  )`);
  await knex.raw(`CREATE INDEX verification_asset_idx ON tagging.verification (asset_id, verified_at DESC)`);
  await knex.raw(`CREATE INDEX verification_date_idx ON tagging.verification (verified_at DESC)`);

  // Grants
  for (const t of ['asset_tag', 'tag_request', 'verification']) {
    await knex.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON tagging.${t} TO iamrs_app`);
  }
  await knex.raw(`GRANT USAGE ON SCHEMA tagging TO iamrs_app`);
  await knex.raw(`ALTER DEFAULT PRIVILEGES IN SCHEMA tagging GRANT SELECT ON TABLES TO iamrs_app`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`DROP SCHEMA IF EXISTS tagging CASCADE`);
}
