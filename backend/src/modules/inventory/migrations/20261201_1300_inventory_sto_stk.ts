import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // ── Store Transfers ────────────────────────────────────────────────────────
  // MSK moves stock between two stores (e.g. main → departmental top-up).
  // No workflow approval — posted directly by MSK.
  await knex.raw(`
    CREATE TABLE inventory.store_transfer (
      id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no        text UNIQUE,                    -- STO/COUNTY/FY/000001
      from_store_id uuid NOT NULL REFERENCES inventory.store(id),
      to_store_id   uuid NOT NULL REFERENCES inventory.store(id),
      transfer_date date NOT NULL DEFAULT CURRENT_DATE,
      reason        text,
      notes         text,
      state         text NOT NULL DEFAULT 'draft'
                    CHECK (state IN ('draft','posted','cancelled')),
      CONSTRAINT different_stores CHECK (from_store_id <> to_store_id),
      created_at    timestamptz NOT NULL DEFAULT now(),
      created_by    uuid,
      updated_at    timestamptz NOT NULL DEFAULT now(),
      updated_by    uuid,
      row_version   int NOT NULL DEFAULT 1
    )
  `);

  await knex.raw(`CREATE INDEX ON inventory.store_transfer(from_store_id)`);
  await knex.raw(`CREATE INDEX ON inventory.store_transfer(to_store_id)`);

  await knex.raw(`
    CREATE TABLE inventory.store_transfer_line (
      id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      transfer_id     uuid NOT NULL REFERENCES inventory.store_transfer(id) ON DELETE CASCADE,
      variant_id      uuid NOT NULL REFERENCES inventory.item_variant(id),
      quantity        numeric(18,3) NOT NULL CHECK (quantity > 0),
      unit_cost       numeric(18,4) NOT NULL DEFAULT 0, -- filled from FROM store MAC on posting
      line_total      numeric(18,2) GENERATED ALWAYS AS (ROUND((quantity * unit_cost)::numeric, 2)) STORED,
      UNIQUE (transfer_id, variant_id)
    )
  `);

  await knex.raw(`CREATE INDEX ON inventory.store_transfer_line(transfer_id)`);

  // ── Stock-take ─────────────────────────────────────────────────────────────
  // MSK does a physical count. DACO approves variances. On posting, balances adjusted.
  await knex.raw(`
    CREATE TABLE inventory.stocktake (
      id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no      text UNIQUE,                        -- STK/DEPT/FY/000001
      store_id    uuid NOT NULL REFERENCES inventory.store(id),
      count_date  date NOT NULL DEFAULT CURRENT_DATE,
      notes       text,
      state       text NOT NULL DEFAULT 'draft'
                  CHECK (state IN ('draft','submitted','in_approval','posted','returned','rejected','cancelled')),
      workflow_instance_id uuid,
      post_error  text,
      created_at  timestamptz NOT NULL DEFAULT now(),
      created_by  uuid,
      updated_at  timestamptz NOT NULL DEFAULT now(),
      updated_by  uuid,
      row_version int NOT NULL DEFAULT 1
    )
  `);

  await knex.raw(`CREATE INDEX ON inventory.stocktake(store_id)`);
  await knex.raw(`CREATE INDEX ON inventory.stocktake(state)`);

  await knex.raw(`
    CREATE TABLE inventory.stocktake_line (
      id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      stocktake_id  uuid NOT NULL REFERENCES inventory.stocktake(id) ON DELETE CASCADE,
      variant_id    uuid NOT NULL REFERENCES inventory.item_variant(id),
      system_qty    numeric(18,3) NOT NULL,            -- balance when stocktake was opened
      counted_qty   numeric(18,3) NOT NULL,            -- what MSK physically counted
      variance      numeric(18,3) GENERATED ALWAYS AS (counted_qty - system_qty) STORED,
      unit_cost     numeric(18,4) NOT NULL DEFAULT 0,  -- MAC at time of count
      notes         text,
      UNIQUE (stocktake_id, variant_id)
    )
  `);

  await knex.raw(`CREATE INDEX ON inventory.stocktake_line(stocktake_id)`);

  // grants
  for (const t of ['store_transfer', 'store_transfer_line', 'stocktake', 'stocktake_line']) {
    await knex.raw(`GRANT SELECT, INSERT, UPDATE ON inventory.${t} TO iamrs_app`);
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`DROP TABLE IF EXISTS inventory.stocktake_line, inventory.stocktake, inventory.store_transfer_line, inventory.store_transfer CASCADE`);
}
