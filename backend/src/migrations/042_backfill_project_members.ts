import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Backfill project_members table with project managers who aren't already members
  // This fixes the bug where project managers couldn't see their own projects
  await knex.raw(`
    INSERT INTO project_members (project_id, user_id, role, assigned_at)
    SELECT 
      p.id as project_id,
      p.project_manager_id as user_id,
      'manager' as role,
      CURRENT_TIMESTAMP as assigned_at
    FROM projects p
    LEFT JOIN project_members pm ON p.id = pm.project_id AND pm.user_id = p.project_manager_id
    WHERE p.project_manager_id IS NOT NULL
    AND pm.id IS NULL
    ON CONFLICT (project_id, user_id) DO NOTHING
  `);
}

export async function down(_knex: Knex): Promise<void> {
  // Not reversible - would need to identify which records were added by this migration
  console.log('Migration to backfill project_members is not reversible');
}
