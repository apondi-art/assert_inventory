import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  const hasTable = await knex.schema.hasTable('requisitions');
  if (!hasTable) return;

  // Check if implementation_completed_by column already exists
  const columnExists = await knex.raw(`
    SELECT column_name FROM information_schema.columns 
    WHERE table_name = 'requisitions' AND column_name = 'implementation_completed_by'
  `);

  if (!columnExists.rows || columnExists.rows.length === 0) {
    // Add only the new columns using raw SQL
    await knex.raw(`
      ALTER TABLE requisitions 
      ADD COLUMN implementation_completed_by UUID,
      ADD COLUMN implementation_completed_at TIMESTAMP,
      ADD COLUMN implementation_completion_reason TEXT,
      ADD COLUMN implementation_completion_files TEXT
    `);
  }

  // Update CHECK constraint to include 'implementation' and 'completed'
  const constraintCheck = await knex.raw(`
    SELECT conname FROM pg_constraint 
    WHERE conname = 'requisitions_status_check'
  `);

  if (constraintCheck.rows && constraintCheck.rows.length > 0) {
    await knex.raw(`
      ALTER TABLE requisitions DROP CONSTRAINT IF EXISTS "requisitions_status_check"
    `);
    await knex.raw(`
      ALTER TABLE requisitions ADD CONSTRAINT "requisitions_status_check" 
      CHECK (status = ANY (ARRAY['pending'::text, 'reviewed'::text, 'approved'::text, 'rejected'::text, 'awarded'::text, 'implementation'::text, 'completed'::text]))
    `);
  }
}

export async function down(knex: Knex): Promise<void> {
  const hasTable = await knex.schema.hasTable('requisitions');
  if (!hasTable) return;

  // Drop new columns
  await knex.raw(`
    ALTER TABLE requisitions 
    DROP COLUMN IF EXISTS implementation_completed_by,
    DROP COLUMN IF EXISTS implementation_completed_at,
    DROP COLUMN IF EXISTS implementation_completion_reason,
    DROP COLUMN IF EXISTS implementation_completion_files
  `);

  // Restore original CHECK constraint
  await knex.raw(`
    ALTER TABLE requisitions DROP CONSTRAINT IF EXISTS "requisitions_status_check"
  `);
  
  await knex.raw(`
    ALTER TABLE requisitions ADD CONSTRAINT "requisitions_status_check" 
    CHECK (status = ANY (ARRAY['pending'::text, 'reviewed'::text, 'approved'::text, 'rejected'::text, 'awarded'::text]))
  `);
}
