import { db } from '../../platform/db.js';
import { defineJob } from '../../platform/jobs.js';
import { logger } from '../../platform/logger.js';
import { loadAuthUser } from '../iam/user-loader.js';
import { prepareDep } from './valuation.service.js';
import type { Ctx } from '../../platform/context.js';

/** Build a minimal system Ctx from the first available HAMU user. */
async function systemCtx(jobId: string): Promise<Ctx | null> {
  const row = await db('iam.users as u')
    .join('iam.user_roles as r', (j) => j.on('r.user_id', 'u.id').onNull('r.revoked_at'))
    .where('u.status', 'active')
    .where('r.role_code', 'HAMU')
    .orderBy('u.created_at')
    .first('u.id');
  if (!row) return null;
  const user = await loadAuthUser(db, row.id);
  if (!user) return null;
  return { user, sessionId: '', requestId: `job-${jobId}`, ip: '127.0.0.1', userAgent: 'scheduler', stepUpValid: false };
}

export function registerValuationJobs(): void {
  /**
   * On the 1st of each month at 05:00 — after the previous month has been closed by Finance —
   * find the most recently soft-closed or closed period that has no dep_run yet and prepare it.
   * The run lands in draft state; the AMU Officer reviews, the Head of AMU posts it.
   */
  defineJob('valuation.dep_auto', async () => {
    const period = await db('core.period')
      .whereIn('status', ['soft_closed', 'closed'])
      .whereNotExists(
        db('valuation.dep_run as dr')
          .whereRaw('dr.period_id = core.period.id')
          .whereNot('dr.state', 'cancelled'),
      )
      .orderBy('ends_on', 'desc')
      .first();

    if (!period) {
      logger.info('valuation.dep_auto: no eligible closed period without a dep_run');
      return;
    }

    const ctx = await systemCtx('dep_auto');
    if (!ctx) {
      logger.warn('valuation.dep_auto: no active HAMU user found — skipping auto-prepare');
      return;
    }

    try {
      const runId = await prepareDep(db, ctx, period.id);
      logger.info({ runId, period: period.id }, 'valuation.dep_auto: depreciation run prepared');
    } catch (err: any) {
      // "already exists" is fine if the job fires twice (idempotent guard in prepareDep)
      if (err?.message?.includes('already exists')) return;
      throw err;
    }
  }, { cron: '0 5 1 * *' });
}
