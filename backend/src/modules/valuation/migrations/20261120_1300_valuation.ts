import type { Knex } from 'knex';

const audit = `created_at timestamptz NOT NULL DEFAULT now(), created_by uuid, updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid, row_version int NOT NULL DEFAULT 1`;
const DOC_STATES = `'draft','submitted','in_approval','approved','posted','returned','rejected','cancelled','reversed'`;

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`CREATE SCHEMA IF NOT EXISTS valuation`);

  // ── depreciation rate proposals (RTE document) ────────────────────────────
  // The Valuer proposes rates; HAMU approves; they become effective from a date.
  await knex.raw(`CREATE TABLE valuation.rate (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no text,
      state text NOT NULL DEFAULT 'draft' CHECK (state IN (${DOC_STATES})),
      class_code text NOT NULL,
      sub_category_id uuid REFERENCES core.code_value(id),  -- null = applies to whole class
      method text NOT NULL DEFAULT 'straight_line'
          CHECK (method IN ('straight_line','reducing_balance','units_of_production','depletion','none')),
      annual_rate_pct numeric(8,4),    -- e.g. 20.0000 = 20% p.a.
      useful_life_years numeric(6,2),
      residual_pct numeric(5,2) NOT NULL DEFAULT 0, -- % of cost kept as residual
      effective_from date NOT NULL,
      effective_to date,              -- null = still current
      notes text,
      workflow_instance_id uuid,
      post_error text,
      ${audit}
  )`);
  await knex.raw(`CREATE INDEX rate_class_idx ON valuation.rate (class_code, effective_from DESC) WHERE state = 'posted'`);
  await knex.raw(`CREATE TRIGGER rate_touch BEFORE UPDATE ON valuation.rate FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── monthly depreciation run (DEP document) ──────────────────────────────
  // Started by a scheduled job on the first working day after a period closes.
  await knex.raw(`CREATE TABLE valuation.dep_run (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no text,
      state text NOT NULL DEFAULT 'draft' CHECK (state IN (${DOC_STATES})),
      period_id uuid NOT NULL REFERENCES core.period(id),
      asset_count int NOT NULL DEFAULT 0,
      total_charge numeric(18,2) NOT NULL DEFAULT 0,
      workflow_instance_id uuid,
      post_error text,
      ${audit},
      UNIQUE (period_id)   -- one run per period
  )`);
  await knex.raw(`CREATE TRIGGER dep_run_touch BEFORE UPDATE ON valuation.dep_run FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── per-asset charge lines (computed on draft, confirmed on posting) ───────
  await knex.raw(`CREATE TABLE valuation.dep_line (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      dep_run_id uuid NOT NULL REFERENCES valuation.dep_run(id) ON DELETE CASCADE,
      asset_id uuid NOT NULL REFERENCES assets.asset(id),
      rate_id uuid REFERENCES valuation.rate(id),
      method text NOT NULL,
      opening_nbv numeric(18,2) NOT NULL,
      charge numeric(18,2) NOT NULL,
      closing_nbv numeric(18,2) NOT NULL,
      UNIQUE (dep_run_id, asset_id)
  )`);
  await knex.raw(`CREATE INDEX dep_line_run_idx ON valuation.dep_line (dep_run_id)`);
  await knex.raw(`CREATE INDEX dep_line_asset_idx ON valuation.dep_line (asset_id)`);

  // ── revaluation / impairment documents (RVL / IMP) ────────────────────────
  await knex.raw(`CREATE TABLE valuation.revaluation (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_type text NOT NULL CHECK (doc_type IN ('RVL','IMP')),
      doc_no text,
      state text NOT NULL DEFAULT 'draft' CHECK (state IN (${DOC_STATES})),
      -- scope: either one asset or a whole class / sub-category
      asset_id uuid REFERENCES assets.asset(id),
      class_code text,
      sub_category_id uuid REFERENCES core.code_value(id),
      -- valuation details
      valuation_date date NOT NULL,
      valuer_name text,
      valuation_basis text,  -- market value | depreciated replacement cost | income approach
      notes text,
      workflow_instance_id uuid,
      post_error text,
      ${audit}
  )`);
  await knex.raw(`CREATE INDEX reval_asset_idx ON valuation.revaluation (asset_id) WHERE asset_id IS NOT NULL`);
  await knex.raw(`CREATE INDEX reval_state_idx ON valuation.revaluation (state) WHERE state IN ('draft','submitted','in_approval','approved')`);
  await knex.raw(`CREATE TRIGGER reval_touch BEFORE UPDATE ON valuation.revaluation FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── per-asset value lines for revaluation / impairment ────────────────────
  await knex.raw(`CREATE TABLE valuation.revaluation_line (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      revaluation_id uuid NOT NULL REFERENCES valuation.revaluation(id) ON DELETE CASCADE,
      asset_id uuid NOT NULL REFERENCES assets.asset(id),
      current_nbv numeric(18,2) NOT NULL,
      new_value numeric(18,2) NOT NULL,
      surplus_deficit numeric(18,2) GENERATED ALWAYS AS (new_value - current_nbv) STORED,
      UNIQUE (revaluation_id, asset_id)
  )`);
  await knex.raw(`CREATE INDEX reval_line_reval_idx ON valuation.revaluation_line (revaluation_id)`);

  // Grants
  for (const t of ['rate', 'dep_run', 'dep_line', 'revaluation', 'revaluation_line']) {
    await knex.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON valuation.${t} TO iamrs_app`);
  }
  await knex.raw(`GRANT USAGE ON SCHEMA valuation TO iamrs_app`);
  await knex.raw(`ALTER DEFAULT PRIVILEGES IN SCHEMA valuation GRANT SELECT ON TABLES TO iamrs_app`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`DROP SCHEMA IF EXISTS valuation CASCADE`);
}
