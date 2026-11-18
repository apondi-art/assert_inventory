
import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('complaint_activity', table => {
    table.uuid('actor_id').nullable().alter();
  });
}

export async function down(_knex: Knex): Promise<void> {
  // Skip - would require handling existing null values
  console.log('Skipping down migration - actor_id will remain nullable');
}
