import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS project_members (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role VARCHAR(50) DEFAULT 'member',
      assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      assigned_by UUID REFERENCES users(id),
      UNIQUE(project_id, user_id)
    )
  `);

  await knex.raw(`
    CREATE INDEX idx_project_members_project_id ON project_members(project_id)
  `);
  
  await knex.raw(`
    CREATE INDEX idx_project_members_user_id ON project_members(user_id)
  `);

  // Automatically assign project managers to their projects
  await knex.raw(`
    INSERT INTO project_members (project_id, user_id, role)
    SELECT id, project_manager_id, 'manager'
    FROM projects
    WHERE project_manager_id IS NOT NULL
    ON CONFLICT (project_id, user_id) DO NOTHING
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TABLE IF EXISTS project_members CASCADE');
}
