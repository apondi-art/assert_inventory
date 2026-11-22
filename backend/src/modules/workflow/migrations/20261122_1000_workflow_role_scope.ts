import type { Knex } from 'knex';

/**
 * New step scope `role_only`: anyone holding the role qualifies, whatever their scope (county, department, store).
 * Needed for roles that are scoped to a store (e.g. the Main County Storekeeper), which `county` never matched.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE workflow.step DROP CONSTRAINT IF EXISTS step_scope_rule_check`);
  await knex.raw(`ALTER TABLE workflow.step ADD CONSTRAINT step_scope_rule_check
    CHECK (scope_rule IN ('initiator_department','receiving_department','county','named_user','role_only'))`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`UPDATE workflow.step SET scope_rule = 'county' WHERE scope_rule = 'role_only'`);
  await knex.raw(`ALTER TABLE workflow.step DROP CONSTRAINT IF EXISTS step_scope_rule_check`);
  await knex.raw(`ALTER TABLE workflow.step ADD CONSTRAINT step_scope_rule_check
    CHECK (scope_rule IN ('initiator_department','receiving_department','county','named_user'))`);
}
