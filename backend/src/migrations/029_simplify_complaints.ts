import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.transaction(async (trx) => {
    await trx.raw(`
      ALTER TABLE complaints
      ADD COLUMN IF NOT EXISTS complaint_officer_id UUID REFERENCES staff(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS committee_members JSONB,
      ADD COLUMN IF NOT EXISTS resolution_details TEXT,
      ADD COLUMN IF NOT EXISTS handling_notes TEXT
    `);

    await trx.raw(`
      UPDATE complaints
      SET complaint_officer_id = created_by_receiver_id
      WHERE created_by_receiver_id IS NOT NULL
    `);

    await trx.raw(`
      UPDATE complaints
      SET status = 'submitted'
      WHERE status::text IN ('assigned', 'reassigned', 'in_progress', 'needs_reassignment')
    `);

    await trx.raw(`
      ALTER TYPE attachment_type ADD VALUE IF NOT EXISTS 'resolution';
      ALTER TYPE attachment_type ADD VALUE IF NOT EXISTS 'supporting_evidence';
      ALTER TYPE attachment_type ADD VALUE IF NOT EXISTS 'other';
    `);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.transaction(async (trx) => {
    await trx.raw(`
      ALTER TABLE complaints
      DROP COLUMN IF EXISTS complaint_officer_id,
      DROP COLUMN IF EXISTS committee_members,
      DROP COLUMN IF EXISTS resolution_details,
      DROP COLUMN IF EXISTS handling_notes
    `);
  });
}