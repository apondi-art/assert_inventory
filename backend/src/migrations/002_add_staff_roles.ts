import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('departments', (table) => {
    table.jsonb('available_roles').nullable();
  });

  await knex.schema.alterTable('staff', (table) => {
    table.jsonb('roles').nullable();
  });

  await knex.schema.alterTable('email_invitations', (table) => {
    table.jsonb('roles').nullable();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('email_invitations', (table) => {
    table.dropColumn('roles');
  });

  await knex.schema.alterTable('staff', (table) => {
    table.dropColumn('roles');
  });

  await knex.schema.alterTable('departments', (table) => {
    table.dropColumn('available_roles');
  });
}
