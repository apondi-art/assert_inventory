import type { Knex } from 'knex';

/** Plain-language wording for the permissions screen. Defaults come from code; admins can edit them. */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE iam.permissions ADD COLUMN IF NOT EXISTS label text, ADD COLUMN IF NOT EXISTS description text,
                  ADD COLUMN IF NOT EXISTS group_label text, ADD COLUMN IF NOT EXISTS sort_order int NOT NULL DEFAULT 0`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE iam.permissions DROP COLUMN IF EXISTS label, DROP COLUMN IF EXISTS description, DROP COLUMN IF EXISTS group_label, DROP COLUMN IF EXISTS sort_order`);
}
