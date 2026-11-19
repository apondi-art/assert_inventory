import { closeDb, db } from '../platform/db.js';
import { runSeed } from '../seed/index.js';
import { config } from '../platform/config.js';

try {
  await runSeed(db, (process.argv[2] as 'none' | 'reference' | 'demo' | undefined) ?? config().SEED);
  console.log('seeded');
} finally {
  await closeDb();
}
