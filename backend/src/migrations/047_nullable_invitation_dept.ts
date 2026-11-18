import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Make department_id nullable — use raw to avoid Knex generating a TYPE cast
  await knex.raw(`ALTER TABLE email_invitations ALTER COLUMN department_id DROP NOT NULL`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE email_invitations ALTER COLUMN department_id SET NOT NULL`);
}
