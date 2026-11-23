import type { Knex } from 'knex';

/**
 * The initial migration created an inline CHECK on finance.accrual.state that omits 'reversed'.
 * POST /finance/accruals/:id/reverse therefore always returns 422 from the DB constraint.
 * Add 'reversed' to the allowed states.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE finance.accrual
      DROP CONSTRAINT IF EXISTS accrual_state_check
  `);
  await knex.raw(`
    ALTER TABLE finance.accrual
      ADD CONSTRAINT accrual_state_check
        CHECK (state IN ('open','partial','utilised','overdue','cancelled','reversed'))
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE finance.accrual
      DROP CONSTRAINT IF EXISTS accrual_state_check
  `);
  await knex.raw(`
    ALTER TABLE finance.accrual
      ADD CONSTRAINT accrual_state_check
        CHECK (state IN ('open','partial','utilised','overdue','cancelled'))
  `);
}
