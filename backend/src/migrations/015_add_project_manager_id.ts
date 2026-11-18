import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('projects', (table) => {
    table.uuid('project_manager_id').nullable().references('id').inTable('users').onDelete('SET NULL');
  });

  // Try to populate project_manager_id based on project_manager_name if possible
  // This is best effort for existing data
  await knex.raw(`
    UPDATE projects 
    SET project_manager_id = users.id 
    FROM users 
    WHERE projects.project_manager_name = users.full_name
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('projects', (table) => {
    table.dropColumn('project_manager_id');
  });
}
