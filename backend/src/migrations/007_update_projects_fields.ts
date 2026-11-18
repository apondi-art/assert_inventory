import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE projects 
    DROP COLUMN IF EXISTS project_manager_id
  `);

  await knex.raw(`
    ALTER TABLE projects 
    ADD COLUMN project_manager_name VARCHAR(255) NOT NULL DEFAULT ''
  `);

  await knex.raw(`
    ALTER TABLE projects 
    ALTER COLUMN requisition_id SET NOT NULL
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE projects 
    DROP COLUMN IF EXISTS project_manager_name
  `);

  await knex.raw(`
    ALTER TABLE projects 
    ADD COLUMN project_manager_id UUID REFERENCES users(id)
  `);

  await knex.raw(`
    ALTER TABLE projects 
    ALTER COLUMN requisition_id DROP NOT NULL
  `);
}
