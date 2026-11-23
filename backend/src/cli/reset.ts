import { closeDb, db } from '../platform/db.js';
import { config } from '../platform/config.js';
import { migrateLatest } from '../platform/migrate.js';
import { runSeed } from '../seed/index.js';

if (config().NODE_ENV === 'production') throw new Error('db:reset refuses to run in production');
try {
  for (const s of ['assets', 'inventory', 'projects', 'finance', 'finance_registers', 'legal_registers', 'legal', 'valuation', 'tagging', 'files', 'core', 'iam', 'workflow', 'audit', 'notifications', 'reporting', 'imports', 'platform']) await db.raw(`DROP SCHEMA IF EXISTS ${s} CASCADE`);
  await db.raw('DROP TABLE IF EXISTS knex_migrations, knex_migrations_lock CASCADE');
  console.log('applied:', await migrateLatest(db));
  await runSeed(db, (process.env.SEED as 'reference' | 'demo' | undefined) ?? 'demo');
  console.log('reset + seeded');
} finally {
  await closeDb();
}
