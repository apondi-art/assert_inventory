import type { Db } from '../../platform/db.js';
import { config } from '../../platform/config.js';
import { logger } from '../../platform/logger.js';
import { emailHtml, sendMail } from './mailer.js';

const render = (tpl: string, vars: Record<string, unknown>): string =>
  tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => (vars[k] === undefined || vars[k] === null ? '' : String(vars[k])));

export interface NotifyInput {
  userIds: string[];
  eventType: string;
  vars?: Record<string, unknown>;
  link?: string;
  /** Same key for the same user is delivered once (reminders, daily digests). */
  dedupeKey?: string;
  data?: Record<string, unknown>;
}

/** Create in-app notifications and queue emails (outbox) in the caller's transaction. */
export async function notify(db: Db, input: NotifyInput): Promise<number> {
  const userIds = [...new Set(input.userIds)];
  if (!userIds.length) return 0;
  const tpl = await db('notifications.template').where({ event_type: input.eventType }).first();
  if (!tpl) {
    logger.warn({ eventType: input.eventType }, 'notification template missing');
    return 0;
  }
  const vars = input.vars ?? {};
  const title = render(tpl.title_tpl, vars);
  const body = render(tpl.body_tpl, vars);
  const link = input.link ? `${config().APP_URL}${input.link}` : undefined;
  const users = await db('iam.users').whereIn('id', userIds).where({ status: 'active' }).select('id', 'email');
  const prefs = await db('notifications.preference').where({ event_type: input.eventType }).whereIn('user_id', userIds);
  const prefBy = new Map(prefs.map((p) => [p.user_id as string, p]));
  let n = 0;
  for (const u of users) {
    const p = prefBy.get(u.id);
    const inApp = tpl.mandatory || p?.in_app !== false;
    const email = (tpl.channels as string[]).includes('email') && (tpl.mandatory || p?.email !== false);
    if (inApp) {
      const res = await db('notifications.notification')
        .insert({
          user_id: u.id, event_type: input.eventType, title, body, link: input.link ?? null,
          data: JSON.stringify(input.data ?? {}), dedupe_key: input.dedupeKey ?? null,
        })
        .onConflict(db.raw('(user_id, dedupe_key) WHERE dedupe_key IS NOT NULL'))
        .ignore()
        .returning('id');
      if (!res.length) continue; // duplicate: skip email too
      n++;
    }
    if (email) {
      await db('notifications.email_log').insert({
        user_id: u.id, to_address: u.email, subject: render(tpl.email_subject_tpl ?? tpl.title_tpl, vars),
        body_text: `${body}${link ? `\n\n${link}` : ''}`,
        body_html: emailHtml(title, body, link),
      });
    }
  }
  return n;
}

/** Queue a system email (invite, reset, new device) that is not tied to a template. */
export async function queueEmail(
  db: Db,
  to: { userId?: string; email: string },
  subject: string,
  title: string,
  body: string,
  link?: string,
  cta?: string,
): Promise<void> {
  await db('notifications.email_log').insert({
    user_id: to.userId ?? null, to_address: to.email, subject,
    body_text: `${body}${link ? `\n\n${link}` : ''}`, body_html: emailHtml(title, body, link, cta),
  });
}

/** Deliver queued emails. Called by the worker every few seconds. */
export async function processEmailOutbox(db: Db, batch = 25): Promise<{ sent: number; failed: number }> {
  const rows = await db('notifications.email_log').where({ status: 'queued' }).orderBy('created_at').limit(batch);
  let sent = 0;
  let failed = 0;
  for (const r of rows) {
    try {
      await sendMail(r.to_address, r.subject, r.body_text, r.body_html ?? undefined);
      await db('notifications.email_log').where({ id: r.id }).update({ status: 'sent', sent_at: db.fn.now(), attempts: r.attempts + 1 });
      sent++;
    } catch (err) {
      const attempts = r.attempts + 1;
      await db('notifications.email_log').where({ id: r.id }).update({
        status: attempts >= 5 ? 'failed' : 'queued', attempts, error: String((err as Error).message).slice(0, 500),
      });
      failed++;
    }
  }
  return { sent, failed };
}

/** Resolve users holding any of `roles`, optionally limited to a department/store scope. */
export async function usersWithRoles(db: Db, roles: string[], opts: { departmentId?: string | null; storeId?: string | null } = {}): Promise<string[]> {
  const rows = await db('iam.user_roles as ur')
    .join('iam.users as u', 'u.id', 'ur.user_id')
    .whereIn('ur.role_code', roles)
    .whereNull('ur.revoked_at')
    .andWhere('u.status', 'active')
    .select('ur.user_id', 'ur.scope_type', 'ur.scope_ids');
  const out = new Set<string>();
  for (const r of rows) {
    const ids: string[] = r.scope_ids ?? [];
    if (r.scope_type === 'county') out.add(r.user_id);
    else if (r.scope_type === 'department') {
      if (!opts.departmentId || ids.includes(opts.departmentId)) out.add(r.user_id);
    } else if (r.scope_type === 'store') {
      if (!opts.storeId || ids.includes(opts.storeId)) out.add(r.user_id);
    } else if (r.scope_type === 'own' || r.scope_type === 'none') out.add(r.user_id);
  }
  return [...out];
}
