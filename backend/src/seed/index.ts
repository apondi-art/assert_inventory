import type { Db } from '../platform/db.js';
import { config } from '../platform/config.js';
import { logger } from '../platform/logger.js';
import { hashPassword } from '../modules/iam/passwords.js';
import { seedReference } from './reference.js';
import { seedDemo } from './demo.js';

/** Bootstrap the first Head of AMU from ADMIN_EMAIL / ADMIN_PASSWORD (must change password on first login). */
export async function ensureAdmin(db: Db): Promise<void> {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = config();
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  if (await db('iam.users').where({ email: ADMIN_EMAIL }).first('id')) return;
  const hash = await hashPassword(ADMIN_PASSWORD);
  const [u] = await db('iam.users').insert({ email: ADMIN_EMAIL, full_name: ADMIN_NAME, password_hash: hash, status: 'active', must_change_password: true, job_title: 'Head of Asset Management Unit' }).returning('id');
  await db('iam.password_history').insert({ user_id: u.id, password_hash: hash });
  await db('iam.user_roles').insert({ user_id: u.id, role_code: 'HAMU', scope_type: 'county', scope_ids: [] });
  logger.info({ email: ADMIN_EMAIL }, 'bootstrap admin created (password change required on first login)');
}

export async function runSeed(db: Db, mode = config().SEED): Promise<void> {
  if (mode === 'none') return;
  await seedReference(db);
  await ensureAdmin(db);
  if (mode === 'demo') await seedDemo(db);
}
