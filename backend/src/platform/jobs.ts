import { PgBoss } from 'pg-boss';
import { config } from './config.js';
import { logger } from './logger.js';

/**
 * Background jobs on pg-boss (a Postgres-backed queue): no Redis to deploy. Modules register
 * handlers with defineJob(); the worker process starts them. Without a running worker (tests,
 * `ROLE=web`), enqueue() runs the handler in-process so features still work.
 */
/** `last` is false while the queue will still retry a failed job, so a handler can wait before giving up. */
export interface Attempt { last: boolean }
type Handler = (data: any, attempt: Attempt) => Promise<void>;
/** Without a queue there is no retry. */
const ONLY: Attempt = { last: true };
interface JobDef { name: string; handler: Handler; cron?: string }
const defs = new Map<string, JobDef>();
let boss: PgBoss | null = null;

export function defineJob(name: string, handler: Handler, opts: { cron?: string } = {}): void {
  defs.set(name, { name, handler, cron: opts.cron });
}

export async function startJobs(): Promise<PgBoss> {
  boss = new PgBoss(config().DATABASE_URL);
  boss.on('error', (err) => logger.error({ err }, 'pg-boss error'));
  await boss.start();
  for (const d of defs.values()) {
    await boss.createQueue(d.name);
    await boss.work(d.name, { includeMetadata: true }, async (jobs: { data: unknown; retryCount: number; retryLimit: number }[]) => {
      for (const j of jobs) {
        try {
          await d.handler(j.data ?? {}, { last: j.retryCount >= j.retryLimit });
        } catch (err) {
          logger.error({ err, job: d.name }, 'job failed');
          throw err;
        }
      }
    });
    if (d.cron) await boss.schedule(d.name, d.cron);
  }
  logger.info({ jobs: [...defs.keys()] }, 'job worker started');
  return boss;
}

export async function stopJobs(): Promise<void> {
  if (boss) await boss.stop({ graceful: true, timeout: 10_000 }).catch(() => undefined);
  boss = null;
}

export async function enqueue(name: string, data: object = {}): Promise<void> {
  const d = defs.get(name);
  if (boss) {
    await boss.send(name, data);
    return;
  }
  if (!d) throw new Error(`unknown job ${name}`);
  setImmediate(() => void d.handler(data, ONLY).catch((err) => logger.error({ err, job: name }, 'inline job failed')));
}

/** Run a job's handler now (tests, CLI). */
export async function runJobNow(name: string, data: object = {}, attempt: Attempt = ONLY): Promise<void> {
  const d = defs.get(name);
  if (!d) throw new Error(`unknown job ${name}`);
  await d.handler(data, attempt);
}
export const jobNames = (): string[] => [...defs.keys()];
