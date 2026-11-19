import { logger } from './platform/logger.js';
import { closeDb, db } from './platform/db.js';
import { config } from './platform/config.js';
import { migrateLatest } from './platform/migrate.js';
import { loadMatrix } from './modules/iam/permissions.js';
import { registerPlatformJobs } from './modules/jobs.js';
import { startJobs, stopJobs } from './platform/jobs.js';
import { processEmailOutbox } from './modules/notifications/notifications.service.js';

async function main(): Promise<void> {
  if (config().MIGRATE_ON_START) await migrateLatest(db);
  await loadMatrix(db);
  registerPlatformJobs();
  await startJobs();
  // pg-boss cron is per-minute; email feels better at 10s
  const t = setInterval(() => void processEmailOutbox(db, 50).catch((err) => logger.error({ err }, 'outbox')), 10_000);
  const stop = async () => { clearInterval(t); await stopJobs(); await closeDb(); process.exit(0); };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
main().catch((err) => { logger.error({ err }, 'worker fatal'); process.exit(1); });
