import type { Knex } from 'knex';
import { enableDeptRls } from '../../../platform/rls.js';

export async function up(knex: Knex): Promise<void> {
  await knex.raw('CREATE SCHEMA IF NOT EXISTS inventory');

  // ── item categories ────────────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE inventory.item_category (
      id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      code        text NOT NULL UNIQUE,
      name        text NOT NULL,
      description text,
      active      boolean NOT NULL DEFAULT true,
      created_at  timestamptz NOT NULL DEFAULT now(),
      created_by  uuid,
      updated_at  timestamptz NOT NULL DEFAULT now(),
      updated_by  uuid,
      row_version int  NOT NULL DEFAULT 1
    )
  `);

  // ── items (generic product, e.g. "Pens", "Laptop") ────────────────────────
  await knex.raw(`
    CREATE TABLE inventory.item (
      id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      code            text NOT NULL UNIQUE,
      name            text NOT NULL,
      category_id     uuid NOT NULL REFERENCES inventory.item_category(id),
      unit_of_measure text NOT NULL,          -- Pieces, Reams, Litres, Kg, etc.
      description     text,
      active          boolean NOT NULL DEFAULT true,
      created_at      timestamptz NOT NULL DEFAULT now(),
      created_by      uuid,
      updated_at      timestamptz NOT NULL DEFAULT now(),
      updated_by      uuid,
      row_version     int  NOT NULL DEFAULT 1
    )
  `);

  await knex.raw(`CREATE INDEX ON inventory.item(category_id)`);

  // ── item variants (specific brand/spec, e.g. "Bic Cristal Blue 1.0mm") ────
  // Each variant has its own stock balance, MAC and reorder level.
  await knex.raw(`
    CREATE TABLE inventory.item_variant (
      id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      item_id              uuid NOT NULL REFERENCES inventory.item(id),
      code                 text NOT NULL UNIQUE,
      name                 text NOT NULL,       -- e.g. "Bic Cristal Blue 1.0mm"
      make                 text,                -- e.g. "Bic"
      model                text,                -- e.g. "Cristal"
      specification        text,                -- any extra detail
      reorder_level        numeric(18,3) NOT NULL DEFAULT 0,
      -- capitalisation link: variants above this threshold auto-create a draft asset REG on GRN
      capitalisation_flag  boolean NOT NULL DEFAULT false,
      capitalisation_threshold numeric(18,2),   -- must be set when flag is true
      asset_class_code     text,                -- which asset class (ICT, PM, FURN…) to register into
      active               boolean NOT NULL DEFAULT true,
      created_at           timestamptz NOT NULL DEFAULT now(),
      created_by           uuid,
      updated_at           timestamptz NOT NULL DEFAULT now(),
      updated_by           uuid,
      row_version          int  NOT NULL DEFAULT 1,
      CONSTRAINT cap_threshold_required CHECK (
        capitalisation_flag = false OR (capitalisation_threshold IS NOT NULL AND capitalisation_threshold > 0)
      )
    )
  `);

  await knex.raw(`CREATE INDEX ON inventory.item_variant(item_id)`);

  // ── stores ─────────────────────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE inventory.store (
      id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      code          text NOT NULL UNIQUE,
      name          text NOT NULL,
      store_type    text NOT NULL DEFAULT 'departmental'
                    CHECK (store_type IN ('main','departmental')),
      department_id uuid REFERENCES core.org_unit(id),
      location      text,
      keeper_id     uuid,                        -- current storekeeper (iam.users)
      active        boolean NOT NULL DEFAULT true,
      created_at    timestamptz NOT NULL DEFAULT now(),
      created_by    uuid,
      updated_at    timestamptz NOT NULL DEFAULT now(),
      updated_by    uuid,
      row_version   int  NOT NULL DEFAULT 1
    )
  `);

  await enableDeptRls(knex, 'inventory.store', 'department_id');

  // ── stock balance (one row per variant × store; never deleted) ─────────────
  await knex.raw(`
    CREATE TABLE inventory.stock_balance (
      id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      variant_id    uuid NOT NULL REFERENCES inventory.item_variant(id),
      store_id      uuid NOT NULL REFERENCES inventory.store(id),
      quantity      numeric(18,3) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
      unit_cost     numeric(18,4) NOT NULL DEFAULT 0, -- moving average cost
      total_value   numeric(18,2) GENERATED ALWAYS AS (ROUND((quantity * unit_cost)::numeric, 2)) STORED,
      updated_at    timestamptz NOT NULL DEFAULT now(),
      UNIQUE (variant_id, store_id)
    )
  `);

  await knex.raw(`CREATE INDEX ON inventory.stock_balance(store_id)`);
  await knex.raw(`CREATE INDEX ON inventory.stock_balance(variant_id)`);

  // grants
  for (const t of ['item_category', 'item', 'item_variant', 'store', 'stock_balance']) {
    await knex.raw(`GRANT SELECT, INSERT, UPDATE ON inventory.${t} TO iamrs_app`);
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP SCHEMA IF EXISTS inventory CASCADE');
}
