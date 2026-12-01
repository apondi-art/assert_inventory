import { createApp } from './platform/app.js';
import { config } from './platform/config.js';
import { closeDb, db } from './platform/db.js';
import { logger } from './platform/logger.js';
import { migrateLatest } from './platform/migrate.js';
import { loadMatrix } from './modules/iam/permissions.js';
import { syncDocumentTypes } from './modules/workflow/registry.js';
import { runSeed } from './seed/index.js';
import { registerPlatformJobs } from './modules/jobs.js';
import { registerPlatformDatasets } from './modules/reporting/platform-datasets.js';
import { registerPlatformImporters } from './modules/imports/suppliers.importer.js';
import { registerPlatformSearch } from './modules/reporting/search.js';
import { registerPlatformTiles } from './modules/reporting/reporting.service.js';
import { startJobs, stopJobs } from './platform/jobs.js';
// Dev B + Dev C modules — routers registered via side-effect import
import './mount-modules.js';
import { registerProjectHandlers } from './modules/projects/handlers.js';
import { registerAssetHandlers } from './modules/assets/handlers.js';
import { registerValuationHandlers } from './modules/valuation/handlers.js';
import { registerTaggingHandlers } from './modules/tagging/handlers.js';
import { registerInventoryHandlers } from './modules/inventory/inventory.handlers.js';
import { registerReportingHandlers } from './modules/reporting/export-requests.handlers.js';
import { registerAssetDatasets, registerAssetTiles } from './modules/assets/datasets.js';
import { registerInventoryDatasets } from './modules/inventory/datasets.js';
import { registerFinanceDatasets } from './modules/finance_registers/datasets.js';
import { registerLegalDatasets } from './modules/legal_registers/datasets.js';
import { registerProjectDatasets } from './modules/projects/datasets.js';
import { registerValuationJobs } from './modules/valuation/jobs.js';
import { registerAssetExitChecks } from './modules/assets/exit-checks.js';
import { registerAssetImporters } from './modules/imports/assets.importer.js';
import { registerRecordAttachmentOwners } from './modules/files/record-owners.js';
import { registerInventoryImporters } from './modules/imports/inventory.importer.js';
import { registerValuationImporters } from './modules/imports/valuation.importer.js';
import { registerFinanceImporters } from './modules/imports/finance.importer.js';
import { registerLegalImporters } from './modules/imports/legal.importer.js';
import { registerProjectImporters } from './modules/imports/projects.importer.js';
import { registerCoreImporters } from './modules/imports/core.importer.js';

process.on('unhandledRejection', (reason) => logger.error({ reason }, 'unhandled rejection'));

/** The database container may still be starting (compose, Fly, Kubernetes): retry instead of crashing. */
async function waitForDb(): Promise<void> {
  for (let i = 1; ; i++) {
    try {
      await db.raw('select 1');
      return;
    } catch (err) {
      if (i >= 30) throw err;
      logger.warn({ attempt: i }, 'database not ready, retrying…');
      await new Promise((r) => setTimeout(r, Math.min(1000 * i, 5000)));
    }
  }
}

export async function bootstrap(): Promise<void> {
  // Register workflow document handlers before syncDocumentTypes
  registerProjectHandlers();
  registerAssetHandlers();
  registerValuationHandlers();
  registerTaggingHandlers();
  registerInventoryHandlers();
  registerReportingHandlers();
  registerRecordAttachmentOwners();
  registerAssetExitChecks();
  registerPlatformDatasets();
  registerAssetDatasets();
  registerInventoryDatasets();
  registerFinanceDatasets();
  registerLegalDatasets();
  registerProjectDatasets();
  registerPlatformSearch();
  registerPlatformTiles();
  registerAssetTiles();
  registerPlatformImporters();
  registerAssetImporters();
  registerInventoryImporters();
  registerValuationImporters();
  registerFinanceImporters();
  registerLegalImporters();
  registerProjectImporters();
  registerCoreImporters();
  const c = config();
  await waitForDb();
  if (c.MIGRATE_ON_START) {
    const applied = await migrateLatest(db);
    if (applied.length) logger.info({ applied }, 'migrations applied');
  }
  if (c.SEED !== 'none') await runSeed(db);
  await loadMatrix(db);
  await syncDocumentTypes(db);
}

async function main(): Promise<void> {
  await bootstrap();
  registerPlatformJobs();
  registerValuationJobs();
  const c = config();
  const app = createApp();
  const server = app.listen(c.PORT, '0.0.0.0', () => logger.info({ port: c.PORT, env: c.NODE_ENV }, 'API listening'));
  if (c.ROLE === 'all' && c.RUN_WORKER) await startJobs();
  const stop = async () => {
    server.close();
    await stopJobs();
    await closeDb();
    process.exit(0);
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('server.js') || process.argv[1]?.endsWith('server.ts')) {
  main().catch((err) => {
    logger.error({ err }, 'fatal');
    process.exit(1);
  });
}
