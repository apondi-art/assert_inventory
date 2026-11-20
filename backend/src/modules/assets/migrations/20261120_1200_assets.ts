import type { Knex } from 'knex';

const audit = `created_at timestamptz NOT NULL DEFAULT now(), created_by uuid, updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid, row_version int NOT NULL DEFAULT 1`;

const DOC_STATES = `'draft','submitted','in_approval','approved','posted','returned','rejected','cancelled','reversed'`;

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`CREATE SCHEMA IF NOT EXISTS assets`);

  // ── asset register ───────────────────────────────────────────────────────
  // Lifecycle:  draft → pending → active → (under_maintenance|signed_out|in_transfer|held_for_disposal|impaired) → disposed|written_off
  // Tag status: untagged → tagged → reprint_requested → tagged
  // Verification: never_verified → verified → due → not_found → missing → found
  await knex.raw(`CREATE TABLE assets.asset (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      asset_no text UNIQUE,                               -- generated on posting (null while draft)
      class_code text NOT NULL,                           -- LAND|BLDG|MV|OFF|ICT|FURN|PM|PTA|INTG|RAIL|ROAD|INFRA|BIO|SUBS|WIP
      sub_category_id uuid REFERENCES core.code_value(id),
      description text NOT NULL,
      serial_no text,
      make text,
      model text,
      year_of_purchase int,
      acquisition_date date,
      commissioned_date date,
      source_of_funds_id uuid REFERENCES core.code_value(id),
      mode_of_acquisition_id uuid REFERENCES core.code_value(id),
      acquisition_cost numeric(18,2) NOT NULL DEFAULT 0,  -- updated by REG/MNT/RVL/IMP
      accumulated_dep numeric(18,2) NOT NULL DEFAULT 0,
      nbv numeric(18,2) NOT NULL DEFAULT 0,               -- real-time projection; rebuilt by DEP/RVL/IMP/DSP
      -- organisation
      owner_unit_id uuid REFERENCES core.org_unit(id),   -- owning department/municipality
      custodian_id uuid,                                  -- current responsible officer (iam.users)
      location_unit_id uuid REFERENCES core.org_unit(id),-- room/building/station
      -- status
      lifecycle_status text NOT NULL DEFAULT 'draft'
          CHECK (lifecycle_status IN ('draft','pending','active','under_maintenance','signed_out','in_transfer','held_for_disposal','impaired','disposed','written_off')),
      tag_status text NOT NULL DEFAULT 'untagged'
          CHECK (tag_status IN ('untagged','tagged','reprint_requested')),
      verification_status text NOT NULL DEFAULT 'never_verified'
          CHECK (verification_status IN ('never_verified','verified','due','not_found','missing','found')),
      last_verified_at date,
      -- disposal / write-off fields
      disposal_date date,
      disposal_proceeds numeric(18,2),
      -- class-specific attributes (GPS, licence numbers, specs, etc.)
      attrs jsonb NOT NULL DEFAULT '{}',
      -- flags
      is_opening_balance boolean NOT NULL DEFAULT false,
      condition_id uuid REFERENCES core.code_value(id),
      remarks text,
      ${audit}
  )`);
  await knex.raw(`CREATE INDEX asset_class_idx ON assets.asset (class_code) WHERE lifecycle_status NOT IN ('disposed','written_off')`);
  await knex.raw(`CREATE INDEX asset_owner_idx ON assets.asset (owner_unit_id)`);
  await knex.raw(`CREATE INDEX asset_custodian_idx ON assets.asset (custodian_id)`);
  await knex.raw(`CREATE INDEX asset_no_trgm ON assets.asset USING gin (asset_no gin_trgm_ops)`);
  await knex.raw(`CREATE INDEX asset_desc_trgm ON assets.asset USING gin (description gin_trgm_ops)`);
  await knex.raw(`CREATE TRIGGER asset_touch BEFORE UPDATE ON assets.asset FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── immutable asset ledger ────────────────────────────────────────────────
  // Every value, custody or location change produces a ledger entry.
  await knex.raw(`CREATE TABLE assets.asset_ledger (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      asset_id uuid NOT NULL REFERENCES assets.asset(id),
      event text NOT NULL,              -- cost_set|depreciation|revaluation|impairment|disposal|location_change|custody_change|written_off|reversal
      tx_type text,                     -- REG|DEP|RVL|IMP|DSP|LOS|TRF|MOV|MNT
      tx_ref_no text,
      tx_id uuid,
      period_id uuid REFERENCES core.period(id),
      -- value columns (all nullable; not every event changes value)
      debit numeric(18,2),              -- increase in cost/value
      credit numeric(18,2),             -- decrease in cost/value
      dep_charge numeric(18,2),
      opening_nbv numeric(18,2),
      closing_nbv numeric(18,2),
      -- non-value metadata stored as JSON diff
      field_name text,
      old_value_json jsonb,
      new_value_json jsonb,
      -- who and when
      posted_at timestamptz NOT NULL DEFAULT now(),
      posted_by uuid,
      notes text
  )`);
  await knex.raw(`CREATE INDEX asset_ledger_asset_idx ON assets.asset_ledger (asset_id, posted_at)`);
  await knex.raw(`CREATE INDEX asset_ledger_period_idx ON assets.asset_ledger (period_id) WHERE period_id IS NOT NULL`);
  await knex.raw(`CREATE TRIGGER asset_ledger_no_update BEFORE UPDATE OR DELETE ON assets.asset_ledger FOR EACH ROW EXECUTE FUNCTION guard_insert_only()`);

  // ── registration documents (REG / OPN / TIN / AMD / RCL / FND / MNT / HOV) ──
  await knex.raw(`CREATE TABLE assets.registration (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_type text NOT NULL CHECK (doc_type IN ('REG','OPN','TIN','AMD','RCL','MNT','FND','REV')),
      doc_no text,
      state text NOT NULL DEFAULT 'draft' CHECK (state IN (${DOC_STATES})),
      -- the asset this document creates or amends (null for new-asset docs before posting)
      asset_id uuid REFERENCES assets.asset(id),
      -- asset fields (copied to asset on posting for new-asset docs; diff fields for AMD)
      owner_unit_id uuid REFERENCES core.org_unit(id),
      class_code text,
      sub_category_id uuid REFERENCES core.code_value(id),
      description text,
      serial_no text,
      make text,
      model text,
      year_of_purchase int,
      acquisition_date date,
      commissioned_date date,
      source_of_funds_id uuid REFERENCES core.code_value(id),
      mode_of_acquisition_id uuid REFERENCES core.code_value(id),
      acquisition_cost numeric(18,2),
      condition_id uuid REFERENCES core.code_value(id),
      attrs jsonb NOT NULL DEFAULT '{}',
      remarks text,
      -- amendment / correction fields
      amendment_reason text,
      -- maintenance fields
      maintenance_cost numeric(18,2),
      capitalise_amount numeric(18,2),  -- the part that adds value to the asset
      -- workflow
      workflow_instance_id uuid,
      post_error text,
      notes text,
      ${audit}
  )`);
  await knex.raw(`CREATE INDEX registration_asset_idx ON assets.registration (asset_id) WHERE asset_id IS NOT NULL`);
  await knex.raw(`CREATE INDEX registration_state_idx ON assets.registration (state) WHERE state IN ('draft','submitted','in_approval','approved')`);
  await knex.raw(`CREATE TRIGGER registration_touch BEFORE UPDATE ON assets.registration FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── movement documents (MOV — same-department location change) ────────────
  await knex.raw(`CREATE TABLE assets.movement (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no text,
      state text NOT NULL DEFAULT 'draft' CHECK (state IN (${DOC_STATES})),
      moved_on date NOT NULL DEFAULT current_date,
      reason_id uuid REFERENCES core.code_value(id),
      notes text,
      workflow_instance_id uuid,
      post_error text,
      ${audit}
  )`);
  await knex.raw(`CREATE TABLE assets.movement_line (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      movement_id uuid NOT NULL REFERENCES assets.movement(id) ON DELETE CASCADE,
      asset_id uuid NOT NULL REFERENCES assets.asset(id),
      from_unit_id uuid REFERENCES core.org_unit(id),
      to_unit_id uuid NOT NULL REFERENCES core.org_unit(id)
  )`);
  await knex.raw(`CREATE INDEX movement_state_idx ON assets.movement (state) WHERE state IN ('draft','submitted','in_approval','approved')`);
  await knex.raw(`CREATE INDEX movement_line_mov_idx ON assets.movement_line (movement_id)`);
  await knex.raw(`CREATE TRIGGER movement_touch BEFORE UPDATE ON assets.movement FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── transfer documents (TRF — cross-department) ───────────────────────────
  await knex.raw(`CREATE TABLE assets.transfer (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no text,
      state text NOT NULL DEFAULT 'draft' CHECK (state IN (${DOC_STATES})),
      from_dept_id uuid NOT NULL REFERENCES core.org_unit(id),
      to_dept_id uuid NOT NULL REFERENCES core.org_unit(id),
      transferred_on date NOT NULL DEFAULT current_date,
      reason_id uuid REFERENCES core.code_value(id),
      notes text,
      workflow_instance_id uuid,
      post_error text,
      ${audit}
  )`);
  await knex.raw(`CREATE TABLE assets.transfer_line (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      transfer_id uuid NOT NULL REFERENCES assets.transfer(id) ON DELETE CASCADE,
      asset_id uuid NOT NULL REFERENCES assets.asset(id),
      to_location_id uuid REFERENCES core.org_unit(id),
      to_custodian_id uuid    -- optional new custodian in receiving dept
  )`);
  await knex.raw(`CREATE INDEX transfer_state_idx ON assets.transfer (state) WHERE state IN ('draft','submitted','in_approval','approved')`);
  await knex.raw(`CREATE INDEX transfer_line_trx_idx ON assets.transfer_line (transfer_id)`);
  await knex.raw(`CREATE TRIGGER transfer_touch BEFORE UPDATE ON assets.transfer FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── custody / handover documents (ASG / HOV) ──────────────────────────────
  await knex.raw(`CREATE TABLE assets.custody_change (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_type text NOT NULL CHECK (doc_type IN ('ASG','HOV')),
      doc_no text,
      state text NOT NULL DEFAULT 'draft' CHECK (state IN (${DOC_STATES})),
      from_custodian_id uuid,
      to_custodian_id uuid NOT NULL,
      location_unit_id uuid REFERENCES core.org_unit(id),
      acknowledged_at timestamptz,
      acknowledged_by uuid,
      notes text,
      workflow_instance_id uuid,
      post_error text,
      ${audit}
  )`);
  await knex.raw(`CREATE TABLE assets.custody_line (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      custody_change_id uuid NOT NULL REFERENCES assets.custody_change(id) ON DELETE CASCADE,
      asset_id uuid NOT NULL REFERENCES assets.asset(id)
  )`);
  await knex.raw(`CREATE INDEX custody_state_idx ON assets.custody_change (state) WHERE state IN ('draft','submitted','in_approval','approved')`);
  await knex.raw(`CREATE INDEX custody_line_cc_idx ON assets.custody_line (custody_change_id)`);
  await knex.raw(`CREATE TRIGGER custody_touch BEFORE UPDATE ON assets.custody_change FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── disposal documents (DSP) ──────────────────────────────────────────────
  await knex.raw(`CREATE TABLE assets.disposal (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no text,
      state text NOT NULL DEFAULT 'draft' CHECK (state IN (${DOC_STATES})),
      asset_id uuid NOT NULL REFERENCES assets.asset(id),
      reason_id uuid REFERENCES core.code_value(id),
      method_id uuid REFERENCES core.code_value(id),   -- sale | scrap | donation | transfer_out
      condition_assessment text,
      board_survey_ref text,
      market_value numeric(18,2),
      expected_proceeds numeric(18,2),
      actual_proceeds numeric(18,2),
      disposal_date date,
      gain_loss numeric(18,2),                          -- computed on posting: proceeds - NBV at posting
      notes text,
      workflow_instance_id uuid,
      post_error text,
      ${audit}
  )`);
  await knex.raw(`CREATE INDEX disposal_asset_idx ON assets.disposal (asset_id)`);
  await knex.raw(`CREATE INDEX disposal_state_idx ON assets.disposal (state) WHERE state IN ('draft','submitted','in_approval','approved')`);
  await knex.raw(`CREATE TRIGGER disposal_touch BEFORE UPDATE ON assets.disposal FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── loss / write-off documents (LOS) ──────────────────────────────────────
  await knex.raw(`CREATE TABLE assets.loss (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no text,
      state text NOT NULL DEFAULT 'draft' CHECK (state IN (${DOC_STATES})),
      asset_id uuid NOT NULL REFERENCES assets.asset(id),
      incident_type text NOT NULL CHECK (incident_type IN ('loss','theft','damage','destruction')),
      incident_date date NOT NULL,
      police_ref text,
      investigation_ref text,
      nbv_at_loss numeric(18,2),                         -- filled from asset on posting
      notes text,
      workflow_instance_id uuid,
      post_error text,
      ${audit}
  )`);
  await knex.raw(`CREATE INDEX loss_asset_idx ON assets.loss (asset_id)`);
  await knex.raw(`CREATE INDEX loss_state_idx ON assets.loss (state) WHERE state IN ('draft','submitted','in_approval','approved')`);
  await knex.raw(`CREATE TRIGGER loss_touch BEFORE UPDATE ON assets.loss FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── RLS: department-scoped assets ─────────────────────────────────────────
  await knex.raw(`ALTER TABLE assets.asset ENABLE ROW LEVEL SECURITY`);
  await knex.raw(`CREATE POLICY asset_scope ON assets.asset AS PERMISSIVE FOR SELECT TO iamrs_app
      USING (app_is_county_wide() OR owner_unit_id = ANY(app_dept_ids()))`);
  // Grant DML to app role
  for (const t of ['asset', 'asset_ledger', 'registration', 'movement', 'movement_line', 'transfer', 'transfer_line', 'custody_change', 'custody_line', 'disposal', 'loss']) {
    await knex.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON assets.${t} TO iamrs_app`);
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`DROP SCHEMA IF EXISTS assets CASCADE`);
}
