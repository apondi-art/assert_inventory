import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('email_invitations', (table) => {
    table.string('position', 50).notNullable().defaultTo('officer');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('email_invitations', (table) => {
    table.dropColumn('position');
  });
}
