import type { Knex } from 'knex';

/**
 * Make finance.imprest.staff_id nullable so the bulk importer can create
 * imprest records for staff who are not yet system users (identified by name
 * and payroll number only). The duplicate-outstanding-imprest guard in the
 * service already skips the check when staffId is null.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE finance.imprest ALTER COLUMN staff_id DROP NOT NULL`);
}

export async function down(knex: Knex): Promise<void> {
  // Re-applying NOT NULL will fail if any null rows exist — this is intentional.
  await knex.raw(`ALTER TABLE finance.imprest ALTER COLUMN staff_id SET NOT NULL`);
}
