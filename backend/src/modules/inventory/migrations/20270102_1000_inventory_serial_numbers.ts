import type { Knex } from 'knex';

/**
 * Serial numbers for stock items (issue #33).
 *
 * A variant can be marked `serial_tracked` (laptops, phones, meters…). For those,
 * every unit received on a GRN carries a serial number, and issues and store
 * transfers name the units that move. `serial_unit` is the register of units:
 * where each one is now, and the documents that received and issued it.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE inventory.item_variant ADD COLUMN serial_tracked boolean NOT NULL DEFAULT false`);

  // Serials typed on a document line, kept with the line so a returned draft keeps them.
  for (const t of ['grn_line', 'issue_line', 'store_transfer_line']) {
    await knex.raw(`ALTER TABLE inventory.${t} ADD COLUMN serial_nos text[] NOT NULL DEFAULT '{}'`);
  }

  await knex.raw(`
    CREATE TABLE inventory.serial_unit (
      id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      variant_id        uuid NOT NULL REFERENCES inventory.item_variant(id),
      serial_no         text NOT NULL CHECK (btrim(serial_no) <> ''),
      status            text NOT NULL DEFAULT 'in_stock' CHECK (status IN ('in_stock', 'issued')),
      store_id          uuid REFERENCES inventory.store(id),         -- where it is while in stock
      grn_line_id       uuid REFERENCES inventory.grn_line(id),      -- the receipt that brought it in
      issue_line_id     uuid REFERENCES inventory.issue_line(id),    -- the issue that took it out
      asset_reg_id      uuid,                                        -- draft asset registration, when capitalised
      received_on       date NOT NULL,
      issued_on         date,
      created_at        timestamptz NOT NULL DEFAULT now(),
      updated_at        timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT in_stock_has_store CHECK ((status = 'in_stock') = (store_id IS NOT NULL))
    )
  `);
  // One unit per serial number per variant; "abc-1" and "ABC-1" are the same unit.
  await knex.raw(`CREATE UNIQUE INDEX serial_unit_variant_serial ON inventory.serial_unit (variant_id, upper(serial_no))`);
  await knex.raw(`CREATE INDEX ON inventory.serial_unit (store_id, variant_id) WHERE status = 'in_stock'`);
  await knex.raw(`CREATE INDEX ON inventory.serial_unit (upper(serial_no))`);
  await knex.raw(`GRANT SELECT, INSERT, UPDATE ON inventory.serial_unit TO iamrs_app`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`DROP TABLE IF EXISTS inventory.serial_unit`);
  for (const t of ['grn_line', 'issue_line', 'store_transfer_line']) {
    await knex.raw(`ALTER TABLE inventory.${t} DROP COLUMN IF EXISTS serial_nos`);
  }
  await knex.raw(`ALTER TABLE inventory.item_variant DROP COLUMN IF EXISTS serial_tracked`);
}
