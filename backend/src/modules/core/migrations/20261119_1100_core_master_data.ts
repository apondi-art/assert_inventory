import type { Knex } from 'knex';

const audit = `created_at timestamptz NOT NULL DEFAULT now(), created_by uuid, updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid, row_version int NOT NULL DEFAULT 1`;

export async function up(knex: Knex): Promise<void> {
  // One adjacency table for the whole organisation tree (guide §3):
  // County → Department / Municipality → Directorate → Sub-County / Ward → Station → Building → Room / Store
  await knex.raw(`CREATE TABLE core.org_unit (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      parent_id uuid REFERENCES core.org_unit(id),
      kind text NOT NULL CHECK (kind IN ('county','department','municipality','directorate','subcounty','ward','station','building','room','store')),
      unit_type text,
      code text NOT NULL,
      name text NOT NULL,
      is_main_store boolean NOT NULL DEFAULT false,
      active boolean NOT NULL DEFAULT true,
      effective_from date NOT NULL DEFAULT current_date,
      effective_to date,
      ${audit},
      UNIQUE (kind, code)
    )`);
  await knex.raw('CREATE INDEX org_unit_parent_idx ON core.org_unit (parent_id)');
  await knex.raw('CREATE INDEX org_unit_kind_idx ON core.org_unit (kind) WHERE active');
  await knex.raw(`CREATE TRIGGER org_unit_touch BEFORE UPDATE ON core.org_unit FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // Generic code tables: asset classes, categories, sources of funds, modes of acquisition,
  // conditions, reason codes, suppliers, units of measure, currencies, banks, thresholds ...
  await knex.raw(`CREATE TABLE core.code_set (
      code text PRIMARY KEY,
      name text NOT NULL,
      description text,
      hierarchical boolean NOT NULL DEFAULT false,
      attrs_schema jsonb NOT NULL DEFAULT '[]'::jsonb,
      system boolean NOT NULL DEFAULT false
    )`);
  await knex.raw(`CREATE TABLE core.code_value (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      set_code text NOT NULL REFERENCES core.code_set(code),
      parent_id uuid REFERENCES core.code_value(id),
      code text NOT NULL,
      name text NOT NULL,
      attrs jsonb NOT NULL DEFAULT '{}'::jsonb,
      sort_order int NOT NULL DEFAULT 0,
      active boolean NOT NULL DEFAULT true,
      effective_from date NOT NULL DEFAULT current_date,
      effective_to date,
      ${audit},
      UNIQUE (set_code, code)
    )`);
  await knex.raw('CREATE INDEX code_value_set_idx ON core.code_value (set_code) WHERE active');
  await knex.raw('CREATE INDEX code_value_name_trgm ON core.code_value USING gin (name gin_trgm_ops)');
  await knex.raw(`CREATE TRIGGER code_value_touch BEFORE UPDATE ON core.code_value FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  // Financial years (July–June), 12 monthly periods + year-end adjustment period.
  await knex.raw(`CREATE TABLE core.financial_year (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      code text NOT NULL UNIQUE,
      starts_on date NOT NULL,
      ends_on date NOT NULL CHECK (ends_on > starts_on),
      status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
      ${audit}
    )`);
  await knex.raw(`CREATE TABLE core.period (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      financial_year_id uuid NOT NULL REFERENCES core.financial_year(id),
      number int NOT NULL CHECK (number BETWEEN 1 AND 13),
      is_adjustment boolean NOT NULL DEFAULT false,
      starts_on date NOT NULL,
      ends_on date NOT NULL,
      status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','soft_closed','closed')),
      status_changed_at timestamptz,
      status_changed_by uuid,
      ${audit},
      UNIQUE (financial_year_id, number)
    )`);
  await knex.raw('CREATE INDEX period_dates_idx ON core.period (starts_on, ends_on)');

  await knex.raw(`CREATE TABLE core.public_holiday (
      on_date date PRIMARY KEY,
      name text NOT NULL
    )`);
  await knex.raw(`CREATE TABLE core.exchange_rate (
      currency text NOT NULL,
      rate_date date NOT NULL,
      rate numeric(18,6) NOT NULL CHECK (rate > 0),
      source text,
      PRIMARY KEY (currency, rate_date)
    )`);

  // Number series: gap-free because the counter row is locked and incremented
  // inside the posting transaction (a rollback also rolls the number back).
  await knex.raw(`CREATE TABLE core.number_format (
      key text PRIMARY KEY,
      description text NOT NULL,
      template text NOT NULL,
      -- tokens that form the counter scope, e.g. {DEPT,FY} for GRNs, {CLASS,YEAR} for asset codes
      scope_tokens text[] NOT NULL DEFAULT '{}'
    )`);
  await knex.raw(`CREATE TABLE core.number_series (
      key text NOT NULL REFERENCES core.number_format(key),
      scope_key text NOT NULL,
      next_value bigint NOT NULL DEFAULT 1,
      PRIMARY KEY (key, scope_key)
    )`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TABLE IF EXISTS core.number_series, core.number_format, core.exchange_rate, core.public_holiday, core.period, core.financial_year, core.code_value, core.code_set, core.org_unit CASCADE');
}
