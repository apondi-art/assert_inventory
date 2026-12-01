import type { Knex } from 'knex';

/**
 * Capture serial numbers when stock leaves (issue #57).
 *
 * Serials are optional on a GRN, so a store can hold units of a serial-tracked item with
 * no serial on record. When such units are issued or moved to another store, the
 * storekeeper can now type or scan their serials. Those are kept on the line, apart
 * from the recorded units picked from stock, and added to the register on posting.
 * A unit first recorded this way has no known receipt date.
 */
export async function up(knex: Knex): Promise<void> {
  for (const t of ['inventory.issue_line', 'inventory.store_transfer_line']) {
    await knex.raw(`ALTER TABLE ${t} ADD COLUMN captured_serial_nos text[] NOT NULL DEFAULT '{}'`);
  }
  await knex.raw(`ALTER TABLE inventory.serial_unit ADD COLUMN transfer_line_id uuid REFERENCES inventory.store_transfer_line(id)`);
  await knex.raw(`COMMENT ON COLUMN inventory.serial_unit.transfer_line_id IS 'Store transfer on which the serial was first recorded'`);
  await knex.raw(`ALTER TABLE inventory.serial_unit ALTER COLUMN received_on DROP NOT NULL`);
}

export async function down(knex: Knex): Promise<void> {
  // Units first recorded on an issue or transfer have no receipt date; give them that date back.
  await knex.raw(`UPDATE inventory.serial_unit SET received_on = coalesce(issued_on, created_at::date) WHERE received_on IS NULL`);
  await knex.raw(`ALTER TABLE inventory.serial_unit ALTER COLUMN received_on SET NOT NULL`);
  await knex.raw(`ALTER TABLE inventory.serial_unit DROP COLUMN IF EXISTS transfer_line_id`);
  for (const t of ['inventory.issue_line', 'inventory.store_transfer_line']) {
    await knex.raw(`ALTER TABLE ${t} DROP COLUMN IF EXISTS captured_serial_nos`);
  }
}
