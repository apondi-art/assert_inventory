import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  const hasTable = await knex.schema.hasTable('requisitions');
  if (!hasTable) return;

  // Check if columns already exist using raw query
  const columnsExist = await knex.raw(`
    SELECT column_name FROM information_schema.columns 
    WHERE table_name = 'requisitions' AND column_name = 'reviewed_by'
  `);

  if (!columnsExist.rows || columnsExist.rows.length === 0) {
    // Add columns using raw SQL
    await knex.raw(`
      ALTER TABLE requisitions 
      ADD COLUMN reviewed_by UUID,
      ADD COLUMN reviewed_at TIMESTAMP,
      ADD COLUMN reviewed_reason TEXT,
      ADD COLUMN implementation_started_by UUID,
      ADD COLUMN implementation_started_at TIMESTAMP,
      ADD COLUMN finance_action VARCHAR(20),
      ADD COLUMN finance_action_by UUID,
      ADD COLUMN finance_action_at TIMESTAMP,
      ADD COLUMN finance_reason TEXT,
      ADD COLUMN rejection_reason TEXT
    `);
  }

  // Update CHECK constraint to include 'reviewed'
  // First check if it's using enum or text with check constraint
  const constraintCheck = await knex.raw(`
    SELECT conname FROM pg_constraint 
    WHERE conname = 'requisitions_status_check'
  `);

  if (constraintCheck.rows && constraintCheck.rows.length > 0) {
    // Drop and recreate constraint with 'reviewed'
    await knex.raw(`
      ALTER TABLE requisitions DROP CONSTRAINT IF EXISTS "requisitions_status_check"
    `);
    await knex.raw(`
      ALTER TABLE requisitions ADD CONSTRAINT "requisitions_status_check" 
      CHECK (status = ANY (ARRAY['pending'::text, 'reviewed'::text, 'approved'::text, 'rejected'::text, 'awarded'::text]))
    `);
  }

  // Create audit table if not exists
  const hasAuditTable = await knex.schema.hasTable('requisition_audit');
  if (!hasAuditTable) {
    await knex.schema.createTable('requisition_audit', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('requisition_id').references('id').inTable('requisitions').onDelete('CASCADE');
      table.string('action', 50).notNullable();
      table.uuid('performed_by').references('id').inTable('users').onDelete('SET NULL');
      table.timestamp('performed_at').defaultTo(knex.fn.now());
      table.jsonb('details');
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  try {
    await knex.schema.dropTableIfExists('requisition_audit');
  } catch (err) {
    console.log('Drop audit table error:', err);
  }

  const hasTable = await knex.schema.hasTable('requisitions');
  if (!hasTable) return;

  // Remove new columns and restore original constraint
  await knex.raw(`
    ALTER TABLE requisitions DROP CONSTRAINT IF EXISTS "requisitions_status_check"
  `);
  
  await knex.raw(`
    ALTER TABLE requisitions ADD CONSTRAINT "requisitions_status_check" 
    CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'awarded'::text]))
  `);

  await knex.schema.alterTable('requisitions', (table) => {
    table.dropColumn('reviewed_by');
    table.dropColumn('reviewed_at');
    table.dropColumn('reviewed_reason');
    table.dropColumn('implementation_started_by');
    table.dropColumn('implementation_started_at');
    table.dropColumn('finance_action');
    table.dropColumn('finance_action_by');
    table.dropColumn('finance_action_at');
    table.dropColumn('finance_reason');
    table.dropColumn('rejection_reason');
  });
}
