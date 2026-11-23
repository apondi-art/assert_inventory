import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // ── GRN header ─────────────────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE inventory.grn (
      id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no          text UNIQUE,                -- assigned on posting: GRN/DEPT/FY/000001
      store_id        uuid NOT NULL REFERENCES inventory.store(id),
      -- supplier reference fields (supplier does not log in — these link back to their paperwork)
      supplier_name   text NOT NULL,
      lpo_ref         text,                       -- LPO/purchase order reference
      delivery_note   text,                       -- supplier's delivery note number
      invoice_ref     text,                       -- supplier's invoice number
      received_on     date NOT NULL DEFAULT CURRENT_DATE,
      notes           text,
      state           text NOT NULL DEFAULT 'draft'
                      CHECK (state IN ('draft','submitted','in_approval','posted','returned','rejected','cancelled')),
      post_error      text,
      created_at      timestamptz NOT NULL DEFAULT now(),
      created_by      uuid,
      updated_at      timestamptz NOT NULL DEFAULT now(),
      updated_by      uuid,
      row_version     int NOT NULL DEFAULT 1
    )
  `);

  await knex.raw(`CREATE INDEX ON inventory.grn(store_id)`);
  await knex.raw(`CREATE INDEX ON inventory.grn(state)`);

  // ── GRN lines ──────────────────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE inventory.grn_line (
      id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      grn_id      uuid NOT NULL REFERENCES inventory.grn(id) ON DELETE CASCADE,
      variant_id  uuid NOT NULL REFERENCES inventory.item_variant(id),
      quantity    numeric(18,3) NOT NULL CHECK (quantity > 0),
      unit_cost   numeric(18,4) NOT NULL CHECK (unit_cost >= 0),  -- price per unit on this delivery
      line_total  numeric(18,2) GENERATED ALWAYS AS (ROUND((quantity * unit_cost)::numeric, 2)) STORED,
      notes       text,
      -- filled in after posting: the asset registration auto-created for capitalised items
      asset_reg_id uuid,
      UNIQUE (grn_id, variant_id)
    )
  `);

  await knex.raw(`CREATE INDEX ON inventory.grn_line(grn_id)`);
  await knex.raw(`CREATE INDEX ON inventory.grn_line(variant_id)`);

  // ── Stock ledger (append-only audit trail) ─────────────────────────────────
  // Every stock movement — GRN receipt, issue, adjustment, transfer — creates a row here.
  await knex.raw(`
    CREATE TABLE inventory.stock_ledger (
      id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      variant_id      uuid NOT NULL REFERENCES inventory.item_variant(id),
      store_id        uuid NOT NULL REFERENCES inventory.store(id),
      movement_type   text NOT NULL,  -- GRN | ISS | ADJ | TRF_OUT | TRF_IN | OPB
      reference_id    uuid,           -- id of the source document (grn, issue, etc.)
      reference_no    text,           -- human-readable doc no for display
      movement_date   date NOT NULL,
      qty_in          numeric(18,3) NOT NULL DEFAULT 0,
      qty_out         numeric(18,3) NOT NULL DEFAULT 0,
      unit_cost       numeric(18,4) NOT NULL,  -- cost at time of movement
      running_qty     numeric(18,3) NOT NULL,  -- balance after this movement
      running_value   numeric(18,2) NOT NULL,  -- value after this movement
      created_at      timestamptz NOT NULL DEFAULT now(),
      created_by      uuid
    )
  `);

  await knex.raw(`CREATE INDEX ON inventory.stock_ledger(variant_id, store_id)`);
  await knex.raw(`CREATE INDEX ON inventory.stock_ledger(reference_id)`);
  await knex.raw(`CREATE INDEX ON inventory.stock_ledger(movement_date)`);

  // grants
  for (const t of ['grn', 'grn_line', 'stock_ledger']) {
    await knex.raw(`GRANT SELECT, INSERT, UPDATE ON inventory.${t} TO iamrs_app`);
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`DROP TABLE IF EXISTS inventory.stock_ledger, inventory.grn_line, inventory.grn CASCADE`);
}
