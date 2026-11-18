import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Update the check constraint for requisitions status
  await knex.raw(`
    ALTER TABLE requisitions 
    DROP CONSTRAINT IF EXISTS requisitions_status_check;

    ALTER TABLE requisitions 
    ADD CONSTRAINT requisitions_status_check 
    CHECK (status = ANY (ARRAY[
      'initiated'::text, 
      'submitted'::text, 
      'reviewed'::text, 
      'pending_approval'::text,
      'rejected'::text,
      'awarded'::text, 
      'implementation'::text, 
      'completed'::text
    ]));
  `);
}

export async function down(knex: Knex): Promise<void> {
  // Revert the check constraint (remove rejected)
  // Note: This might fail if there are any rows with 'rejected' status
  await knex.raw(`
    ALTER TABLE requisitions 
    DROP CONSTRAINT IF EXISTS requisitions_status_check;

    ALTER TABLE requisitions 
    ADD CONSTRAINT requisitions_status_check 
    CHECK (status = ANY (ARRAY[
      'initiated'::text, 
      'submitted'::text, 
      'reviewed'::text, 
      'pending_approval'::text,
      'awarded'::text, 
      'implementation'::text, 
      'completed'::text
    ]));
  `);
}
