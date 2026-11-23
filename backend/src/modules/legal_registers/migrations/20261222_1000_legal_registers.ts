import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // ── Schema ─────────────────────────────────────────────────────────────────
  await knex.raw(`CREATE SCHEMA IF NOT EXISTS legal`);

  // ── Lease payment schedule ─────────────────────────────────────────────────
  await knex.raw(`CREATE TABLE legal.lease_payment (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    lease_id uuid NOT NULL REFERENCES assets.lease(id) ON DELETE CASCADE,
    payment_no int NOT NULL,
    due_date date NOT NULL,
    amount numeric(18,2) NOT NULL,
    state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','paid','overdue')),
    paid_on date,
    payment_ref text,
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(), created_by uuid
  )`);
  await knex.raw(`CREATE INDEX lease_payment_lease_idx ON legal.lease_payment (lease_id)`);

  // ── Guarantees & Indemnities ───────────────────────────────────────────────
  await knex.raw(`CREATE TABLE legal.guarantee (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    description text NOT NULL,
    beneficiary_name text NOT NULL,
    guarantee_ref text,
    amount numeric(18,2) NOT NULL CHECK (amount > 0),
    rate_pct numeric(7,4) NOT NULL DEFAULT 0,
    start_date date NOT NULL,
    expiry_date date NOT NULL,
    current_amount numeric(18,2) NOT NULL,
    state text NOT NULL DEFAULT 'active' CHECK (state IN ('active','expired','called','cancelled')),
    owner_unit_id uuid REFERENCES core.org_unit(id),
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(), created_by uuid,
    updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid,
    row_version int NOT NULL DEFAULT 1
  )`);
  await knex.raw(`CREATE INDEX guarantee_state_idx ON legal.guarantee (state)`);
  await knex.raw(`CREATE TRIGGER guarantee_touch BEFORE UPDATE ON legal.guarantee FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── Litigation ─────────────────────────────────────────────────────────────
  await knex.raw(`CREATE TABLE legal.litigation (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    case_ref text NOT NULL,
    description text NOT NULL,
    plaintiff text NOT NULL,
    defendant text NOT NULL DEFAULT 'County Government of Kisumu',
    claim_amount numeric(18,2) NOT NULL CHECK (claim_amount >= 0),
    next_hearing_date date,
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','settled','dismissed','won','lost','withdrawn')),
    legal_costs_to_date numeric(18,2) NOT NULL DEFAULT 0,
    owner_unit_id uuid REFERENCES core.org_unit(id),
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(), created_by uuid,
    updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid,
    row_version int NOT NULL DEFAULT 1
  )`);
  await knex.raw(`CREATE TRIGGER litigation_touch BEFORE UPDATE ON legal.litigation FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  await knex.raw(`CREATE TABLE legal.litigation_hearing (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    litigation_id uuid NOT NULL REFERENCES legal.litigation(id) ON DELETE CASCADE,
    hearing_date date NOT NULL,
    outcome text,
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(), created_by uuid
  )`);
  await knex.raw(`CREATE INDEX litigation_hearing_lit_idx ON legal.litigation_hearing (litigation_id)`);

  await knex.raw(`CREATE TABLE legal.litigation_cost (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    litigation_id uuid NOT NULL REFERENCES legal.litigation(id) ON DELETE CASCADE,
    cost_date date NOT NULL DEFAULT current_date,
    amount numeric(18,2) NOT NULL CHECK (amount > 0),
    description text NOT NULL,
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(), created_by uuid
  )`);
  await knex.raw(`CREATE INDEX litigation_cost_lit_idx ON legal.litigation_cost (litigation_id)`);

  // ── Stock Losses Register ──────────────────────────────────────────────────
  await knex.raw(`CREATE TABLE legal.stock_loss (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id uuid NOT NULL REFERENCES inventory.store(id),
    variant_id uuid NOT NULL REFERENCES inventory.item_variant(id),
    loss_date date NOT NULL DEFAULT current_date,
    loss_type text NOT NULL CHECK (loss_type IN ('damage','expiry','theft','shortage','other')),
    quantity numeric(12,4) NOT NULL CHECK (quantity > 0),
    unit_cost numeric(18,2) NOT NULL,
    loss_value numeric(18,2) NOT NULL,
    state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','approved','rejected')),
    police_ref text,
    owner_unit_id uuid REFERENCES core.org_unit(id),
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(), created_by uuid,
    updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid,
    row_version int NOT NULL DEFAULT 1
  )`);
  await knex.raw(`CREATE INDEX stock_loss_store_idx ON legal.stock_loss (store_id)`);
  await knex.raw(`CREATE TRIGGER stock_loss_touch BEFORE UPDATE ON legal.stock_loss FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // ── Grants ─────────────────────────────────────────────────────────────────
  for (const t of ['lease_payment', 'guarantee', 'litigation', 'litigation_hearing', 'litigation_cost', 'stock_loss']) {
    await knex.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON legal.${t} TO iamrs_app`);
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`DROP TABLE IF EXISTS legal.stock_loss CASCADE`);
  await knex.raw(`DROP TABLE IF EXISTS legal.litigation_cost CASCADE`);
  await knex.raw(`DROP TABLE IF EXISTS legal.litigation_hearing CASCADE`);
  await knex.raw(`DROP TABLE IF EXISTS legal.litigation CASCADE`);
  await knex.raw(`DROP TABLE IF EXISTS legal.guarantee CASCADE`);
  await knex.raw(`DROP TABLE IF EXISTS legal.lease_payment CASCADE`);
  await knex.raw(`DROP SCHEMA IF EXISTS legal CASCADE`);
}
