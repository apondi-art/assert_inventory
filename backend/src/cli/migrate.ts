import { closeDb, db } from '../platform/db.js';
import { migrateLatest, migrateRollback, migrateStatus } from '../platform/migrate.js';

const cmd = process.argv[2] ?? 'latest';
try {
  if (cmd === 'latest') console.log('applied:', await migrateLatest(db));
  else if (cmd === 'rollback') console.log('rolled back:', await migrateRollback(db, process.argv[3] === '--all'));
  else if (cmd === 'status') console.log(await migrateStatus(db));
  else throw new Error(`unknown command ${cmd}`);
} finally {
  await closeDb();
}
