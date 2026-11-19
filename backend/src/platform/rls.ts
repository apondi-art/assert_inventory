import type { Knex } from 'knex';

/**
 * Call from a module migration to enable department row-level security on a table.
 *
 *   await enableDeptRls(knex, 'assets.asset', 'owning_department_id');
 *
 * Rows are visible when the session is county-wide (`app.county_wide = true`) or the
 * row's department column is in the session's `app.dept_ids`. Writes obey the same rule.
 * The policy applies to the `iamrs_app` role used by `withScope()`.
 */
export async function enableDeptRls(knex: Knex, table: string, deptColumn: string): Promise<void> {
  const policy = `dept_scope_${table.replace(/\W/g, '_')}`;
  await knex.raw(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
  await knex.raw(`DROP POLICY IF EXISTS ${policy} ON ${table}`);
  await knex.raw(
    `CREATE POLICY ${policy} ON ${table} TO iamrs_app
       USING (app_is_county_wide() OR ${deptColumn} = ANY (app_dept_ids()))
       WITH CHECK (app_is_county_wide() OR ${deptColumn} = ANY (app_dept_ids()))`,
  );
  await knex.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON ${table} TO iamrs_app`);
}

/** Same for store-scoped tables. */
export async function enableStoreRls(knex: Knex, table: string, storeColumn: string): Promise<void> {
  const policy = `store_scope_${table.replace(/\W/g, '_')}`;
  await knex.raw(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
  await knex.raw(`DROP POLICY IF EXISTS ${policy} ON ${table}`);
  await knex.raw(
    `CREATE POLICY ${policy} ON ${table} TO iamrs_app
       USING (app_is_county_wide() OR ${storeColumn} = ANY (app_store_ids()))
       WITH CHECK (app_is_county_wide() OR ${storeColumn} = ANY (app_store_ids()))`,
  );
  await knex.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON ${table} TO iamrs_app`);
}
