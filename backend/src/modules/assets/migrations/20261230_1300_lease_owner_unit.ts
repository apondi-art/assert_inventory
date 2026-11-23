import type { Knex } from 'knex';

/**
 * Give each lease an owning department so leases can be scoped like the other
 * registers. Existing leases take the department of their asset; leases with
 * no asset stay empty and are visible only to county-wide roles until someone
 * sets it. New leases must have one (enforced in createLease).
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE assets.lease ADD COLUMN IF NOT EXISTS owner_unit_id uuid REFERENCES core.org_unit(id)`);
  await knex.raw(`
    UPDATE assets.lease l SET owner_unit_id = a.owner_unit_id
      FROM assets.asset a
     WHERE a.id = l.asset_id AND l.owner_unit_id IS NULL
  `);
  await knex.raw(`CREATE INDEX IF NOT EXISTS lease_owner_unit_idx ON assets.lease (owner_unit_id)`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP INDEX IF EXISTS assets.lease_owner_unit_idx');
  await knex.raw('ALTER TABLE assets.lease DROP COLUMN IF EXISTS owner_unit_id');
}
