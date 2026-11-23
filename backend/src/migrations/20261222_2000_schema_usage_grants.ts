import type { Knex } from 'knex';

/**
 * The inventory, projects, finance and legal schema migrations grant SELECT/INSERT/UPDATE/DELETE
 * on individual tables but omit GRANT USAGE ON SCHEMA, which is required for the iamrs_app role
 * to query those schemas at all when RLS / withScope() is wired up later.
 */
export async function up(knex: Knex): Promise<void> {
  for (const schema of ['inventory', 'projects', 'finance', 'legal']) {
    await knex.raw(`GRANT USAGE ON SCHEMA ${schema} TO iamrs_app`);
    await knex.raw(`ALTER DEFAULT PRIVILEGES IN SCHEMA ${schema} GRANT SELECT ON TABLES TO iamrs_app`);
  }
}

export async function down(_knex: Knex): Promise<void> {
  // No rollback — removing USAGE would break the app
}
