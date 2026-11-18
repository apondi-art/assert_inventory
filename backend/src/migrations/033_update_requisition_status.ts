import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Check if table exists
  const hasTable = await knex.schema.hasTable('requisitions');
  if (!hasTable) return;

  // Add new columns for audit trail
  await knex.schema.alterTable('requisitions', (table) => {
    table.timestamp('approved_at').nullable();
    table.uuid('rejected_by').nullable().references('id').inTable('users');
    table.timestamp('rejected_at').nullable();
  });

  // Drop the old constraint first (so we can update statuses)
  await knex.raw(`
    ALTER TABLE requisitions 
    DROP CONSTRAINT IF EXISTS "requisitions_status_check"
  `);

  // Convert existing 'pending' status to 'initiated'
  await knex('requisitions')
    .where({ status: 'pending' })
    .update({ status: 'initiated' });

  // Convert existing 'approved' status to 'pending_approval' 
  // (these will need admin review in the new workflow)
  await knex('requisitions')
    .where({ status: 'approved' })
    .update({ status: 'pending_approval' });
  
  // Add the new constraint AFTER converting old statuses
  await knex.raw(`
    ALTER TABLE requisitions 
    ADD CONSTRAINT "requisitions_status_check" 
    CHECK (status = ANY (ARRAY[
      'initiated'::text, 
      'submitted'::text, 
      'reviewed'::text, 
      'pending_approval'::text, 
      'rejected'::text, 
      'awarded'::text, 
      'implementation'::text, 
      'completed'::text
    ]))
  `);
}

export async function down(knex: Knex): Promise<void> {
  // Revert to old statuses
  await knex.raw(`
    ALTER TABLE requisitions 
    DROP CONSTRAINT IF EXISTS "requisitions_status_check"
  `);
  
  await knex.raw(`
    ALTER TABLE requisitions 
    ADD CONSTRAINT "requisitions_status_check" 
    CHECK (status = ANY (ARRAY[
      'pending'::text, 
      'reviewed'::text, 
      'approved'::text, 
      'rejected'::text, 
      'awarded'::text, 
      'implementation'::text, 
      'completed'::text
    ]))
  `);

  // Convert back
  await knex('requisitions')
    .where({ status: 'initiated' })
    .update({ status: 'pending' });

  await knex('requisitions')
    .where({ status: 'submitted' })
    .update({ status: 'pending' });

  await knex('requisitions')
    .where({ status: 'pending_approval' })
    .update({ status: 'approved' });

  // Remove columns
  await knex.schema.alterTable('requisitions', (table) => {
    table.dropColumn('approved_at');
    table.dropColumn('rejected_by');
    table.dropColumn('rejected_at');
  });
}
