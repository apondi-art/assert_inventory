import type { Knex } from 'knex';

/** Whole-process wording per transaction: who starts it and what the result is (shown on the Workflows screen). */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE workflow.document_type
    ADD COLUMN IF NOT EXISTS group_label text, ADD COLUMN IF NOT EXISTS description text, ADD COLUMN IF NOT EXISTS start_text text,
    ADD COLUMN IF NOT EXISTS outcome_text text, ADD COLUMN IF NOT EXISTS initiator_roles text[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS started_by_system boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS sort_order int NOT NULL DEFAULT 0`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE workflow.document_type DROP COLUMN IF EXISTS group_label, DROP COLUMN IF EXISTS description, DROP COLUMN IF EXISTS start_text,
    DROP COLUMN IF EXISTS outcome_text, DROP COLUMN IF EXISTS initiator_roles, DROP COLUMN IF EXISTS started_by_system, DROP COLUMN IF EXISTS sort_order`);
}
