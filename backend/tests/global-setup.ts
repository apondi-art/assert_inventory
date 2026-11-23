/** Fresh database for the whole run: drop schemas, migrate, seed reference + demo data. */
export default async function setup(): Promise<void> {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://iamrs:iamrs@localhost:5433/iamrs_test';
  process.env.SEED = 'none';
  process.env.LOG_LEVEL = 'silent';
  const { db } = await import('../src/platform/db.js');
  const { migrateLatest } = await import('../src/platform/migrate.js');
  const { runSeed } = await import('../src/seed/index.js');
  for (const s of ['projects', 'finance', 'legal', 'core', 'iam', 'workflow', 'audit', 'notifications', 'reporting', 'imports', 'platform', 'assets', 'valuation', 'tagging', 'inventory']) await db.raw(`DROP SCHEMA IF EXISTS ${s} CASCADE`);
  await db.raw('DROP TABLE IF EXISTS knex_migrations, knex_migrations_lock CASCADE');
  await migrateLatest(db);
  await runSeed(db, 'demo');
  await db.destroy();
}
