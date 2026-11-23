import type { Knex } from 'knex';

/**
 * Remember which roles each permission was granted to BY DEFAULT when it was last synced, so a later
 * release that changes a default can be proposed to the Head of AMU as a normal change request,
 * without overwriting what the County has edited. Existing databases start with NULL: the first sync records the SHIPPED defaults from the code (never today's
 * grants, which carry the County's own edits) and proposes nothing.
 * Change requests raised by a release have no human requester.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE iam.permissions ADD COLUMN IF NOT EXISTS default_roles text[]`);
  await knex.raw(`ALTER TABLE iam.matrix_changes ALTER COLUMN requested_by DROP NOT NULL`);
  await knex.raw(`ALTER TABLE iam.matrix_changes ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'user' CHECK (source IN ('user','release'))`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`DELETE FROM iam.matrix_changes WHERE requested_by IS NULL`);
  await knex.raw(`ALTER TABLE iam.matrix_changes DROP COLUMN IF EXISTS source`);
  await knex.raw(`ALTER TABLE iam.matrix_changes ALTER COLUMN requested_by SET NOT NULL`);
  await knex.raw(`ALTER TABLE iam.permissions DROP COLUMN IF EXISTS default_roles`);
}
