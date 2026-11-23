import { db } from '../platform/db.js';
import { defineJob } from '../platform/jobs.js';
import { logger } from '../platform/logger.js';
import { processEmailOutbox, notify, usersWithRoles } from './notifications/notifications.service.js';
import { processSla } from './workflow/engine.js';
import { verifyChain } from './audit/audit.service.js';
import { readBatch } from './imports/service.js';
import { processExportJob } from './reporting/reporting.service.js';
import { processPack } from './reporting/treasury.service.js';
import { loadAuthUser } from './iam/user-loader.js';
import type { Ctx } from '../platform/context.js';

let registered = false;

/** Platform jobs. Modules owned by Dev B / Dev C register theirs with defineJob() in their own files. */
export function registerPlatformJobs(): void {
  if (registered) return;
  registered = true;

  defineJob('workflow.sla', async () => { await processSla(db); }, { cron: '*/5 * * * *' });
  defineJob('audit.partitions', async () => { await db.raw('SELECT audit.ensure_partitions(3)'); }, { cron: '0 1 * * *' });
  defineJob('audit.verify', async () => {
    const r = await verifyChain(db);
    if (!r.ok) {
      logger.error(r, 'AUDIT CHAIN BROKEN');
      await notify(db, { userIds: await usersWithRoles(db, ['HAMU', 'ICT', 'IA']), eventType: 'security_alert', vars: { what: 'Audit trail integrity failure', detail: `Hash chain broken in stream(s): ${r.breaks.map((b) => b.stream).join(', ')}` } });
    }
  }, { cron: '30 2 * * *' });
  defineJob('attachments.expiry', async () => {
    // 90 / 30 / 7 days before expiry: insurance, warranty, licence, logbook, lease documents
    for (const days of [90, 30, 7]) {
      const rows = await db('platform.attachment').whereNull('voided_at').whereRaw('expires_on = current_date + ?::int', [days]);
      for (const a of rows) {
        const to = await usersWithRoles(db, ['AMUO']);
        await notify(db, { userIds: to, eventType: 'expiry_alert', vars: { what: a.doc_type, days, ref: a.doc_number ?? a.owner_id, date: a.expires_on }, dedupeKey: `exp-${a.id}-${days}` });
      }
    }
  }, { cron: '0 6 * * *' });
  defineJob('reporting.export', async (data: { jobId: string }) => {
    await processExportJob(db, data.jobId, async (userId): Promise<Ctx> => {
      const user = await loadAuthUser(db, userId);
      if (!user) throw new Error('export owner no longer exists');
      return { user, sessionId: '', requestId: `export-${data.jobId}`, ip: '', userAgent: 'export-job', stepUpValid: false };
    });
  });
  defineJob('imports.read', async (data: { batchId: string }) => { await readBatch(db, data.batchId); });
  defineJob('reporting.treasury_pack', async (data: { packId: string }) => {
    await processPack(db, data.packId, async (userId): Promise<Ctx> => {
      const user = await loadAuthUser(db, userId);
      if (!user) throw new Error('pack owner no longer exists');
      return { user, sessionId: '', requestId: `treasury-pack-${data.packId}`, ip: '', userAgent: 'treasury-pack-job', stepUpValid: false };
    });
  });
  defineJob('reporting.expire_exports', async () => {
    await db('reporting.export_job').where({ status: 'done' }).where('expires_at', '<', db.fn.now()).update({ status: 'expired' });
  }, { cron: '10 * * * *' });
  defineJob('notifications.outbox', async () => { await processEmailOutbox(db, 100); }, { cron: '* * * * *' });
  defineJob('idempotency.purge', async () => { await db('platform.idempotency_key').where('created_at', '<', db.raw(`now() - interval '2 days'`)).del(); }, { cron: '15 3 * * *' });
  defineJob('sessions.purge', async () => { await db('iam.sessions').where('expires_at', '<', db.raw(`now() - interval '30 days'`)).del(); }, { cron: '45 3 * * *' });
}
