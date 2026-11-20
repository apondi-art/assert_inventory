import type { Knex } from 'knex';

const audit = `created_at timestamptz NOT NULL DEFAULT now(), created_by uuid, updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid, row_version int NOT NULL DEFAULT 1`;
const DOC_STATES = `'draft','submitted','in_approval','approved','posted','returned','rejected','cancelled','reversed'`;

export async function up(knex: Knex): Promise<void> {

  // ── sign-out / sign-in (SGO/SGI) ─────────────────────────────────────────
  await knex.raw(`CREATE TABLE assets.signout (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no text,
      asset_id uuid NOT NULL REFERENCES assets.asset(id),
      borrower_id uuid NOT NULL,
      purpose text NOT NULL,
      expected_return_date date NOT NULL,
      signed_out_at timestamptz NOT NULL DEFAULT now(),
      returned_at timestamptz,
      returned_condition_id uuid REFERENCES core.code_value(id),
      return_notes text,
      notes text,
      ${audit}
  )`);
  await knex.raw(`CREATE INDEX signout_asset_idx ON assets.signout (asset_id)`);
  await knex.raw(`CREATE INDEX signout_outstanding_idx ON assets.signout (returned_at) WHERE returned_at IS NULL`);
  await knex.raw(`CREATE TRIGGER signout_touch BEFORE UPDATE ON assets.signout FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── routine maintenance log (RMN) ─────────────────────────────────────────
  await knex.raw(`CREATE TABLE assets.maintenance_log (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      asset_id uuid NOT NULL REFERENCES assets.asset(id),
      maintenance_date date NOT NULL,
      description text NOT NULL,
      cost numeric(18,2),
      contractor text,
      notes text,
      ${audit}
  )`);
  await knex.raw(`CREATE INDEX maintenance_log_asset_idx ON assets.maintenance_log (asset_id)`);
  await knex.raw(`CREATE TRIGGER maintenance_log_touch BEFORE UPDATE ON assets.maintenance_log FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── capitalisation (CAP) ──────────────────────────────────────────────────
  await knex.raw(`CREATE TABLE assets.capitalisation (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no text,
      state text NOT NULL DEFAULT 'draft' CHECK (state IN (${DOC_STATES})),
      project_ref text,
      capitalisation_date date NOT NULL,
      notes text,
      workflow_instance_id uuid,
      post_error text,
      ${audit}
  )`);
  await knex.raw(`CREATE INDEX capitalisation_state_idx ON assets.capitalisation (state) WHERE state IN ('draft','submitted','in_approval','approved')`);
  await knex.raw(`CREATE TRIGGER capitalisation_touch BEFORE UPDATE ON assets.capitalisation FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  await knex.raw(`CREATE TABLE assets.capitalisation_line (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      capitalisation_id uuid NOT NULL REFERENCES assets.capitalisation(id) ON DELETE CASCADE,
      description text NOT NULL,
      class_code text NOT NULL,
      owner_unit_id uuid REFERENCES core.org_unit(id),
      amount numeric(18,2) NOT NULL,
      acquisition_date date,
      asset_id uuid REFERENCES assets.asset(id)
  )`);
  await knex.raw(`CREATE INDEX capitalisation_line_cap_idx ON assets.capitalisation_line (capitalisation_id)`);

  // ── owner change (OWN) ────────────────────────────────────────────────────
  await knex.raw(`CREATE TABLE assets.owner_change (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no text,
      state text NOT NULL DEFAULT 'draft' CHECK (state IN (${DOC_STATES})),
      asset_id uuid NOT NULL REFERENCES assets.asset(id),
      from_unit_id uuid REFERENCES core.org_unit(id),
      to_unit_id uuid NOT NULL REFERENCES core.org_unit(id),
      reason text NOT NULL,
      notes text,
      workflow_instance_id uuid,
      post_error text,
      ${audit}
  )`);
  await knex.raw(`CREATE INDEX owner_change_asset_idx ON assets.owner_change (asset_id)`);
  await knex.raw(`CREATE INDEX owner_change_state_idx ON assets.owner_change (state) WHERE state IN ('draft','submitted','in_approval','approved')`);
  await knex.raw(`CREATE TRIGGER owner_change_touch BEFORE UPDATE ON assets.owner_change FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── lease (LSE) ───────────────────────────────────────────────────────────
  await knex.raw(`CREATE TABLE assets.lease (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no text,
      state text NOT NULL DEFAULT 'draft' CHECK (state IN (${DOC_STATES})),
      lease_type text NOT NULL CHECK (lease_type IN ('in','out')),
      asset_id uuid REFERENCES assets.asset(id),
      lessor_name text,
      lessee_name text,
      start_date date NOT NULL,
      end_date date,
      annual_rent numeric(18,2),
      description text NOT NULL,
      notes text,
      workflow_instance_id uuid,
      post_error text,
      ${audit}
  )`);
  await knex.raw(`CREATE INDEX lease_asset_idx ON assets.lease (asset_id) WHERE asset_id IS NOT NULL`);
  await knex.raw(`CREATE INDEX lease_state_idx ON assets.lease (state) WHERE state IN ('draft','submitted','in_approval','approved')`);
  await knex.raw(`CREATE TRIGGER lease_touch BEFORE UPDATE ON assets.lease FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── grants ────────────────────────────────────────────────────────────────
  for (const t of ['signout', 'maintenance_log', 'capitalisation', 'capitalisation_line', 'owner_change', 'lease']) {
    await knex.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON assets.${t} TO iamrs_app`);
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`DROP TABLE IF EXISTS assets.lease CASCADE`);
  await knex.raw(`DROP TABLE IF EXISTS assets.owner_change CASCADE`);
  await knex.raw(`DROP TABLE IF EXISTS assets.capitalisation_line CASCADE`);
  await knex.raw(`DROP TABLE IF EXISTS assets.capitalisation CASCADE`);
  await knex.raw(`DROP TABLE IF EXISTS assets.maintenance_log CASCADE`);
  await knex.raw(`DROP TABLE IF EXISTS assets.signout CASCADE`);
}
