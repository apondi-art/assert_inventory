import knex, { Knex } from 'knex';
import pg from 'pg';
import { config } from './config.js';
import { logger } from './logger.js';

export type Trx = Knex.Transaction;
export type Db = Knex | Knex.Transaction;

/**
 * Return Postgres `date` (OID 1082) as the plain 'YYYY-MM-DD' string. By default node-pg builds a JS Date
 * at local midnight, which JSON then serialises in UTC: on a host in EAT, 5 Dec becomes
 * "2026-12-04T21:00:00.000Z". A calendar date has no time zone, so it stays a string end to end.
 */
pg.types.setTypeParser(pg.types.builtins.DATE, (v: string) => v);

export function makeKnex(connectionString = config().DATABASE_URL): Knex {
  return knex({
    client: 'pg',
    connection: { connectionString, ssl: config().DB_SSL ? { rejectUnauthorized: false } : false },
    pool: { min: 0, max: config().DB_POOL_MAX },
  });
}

export const db: Knex = makeKnex();

export async function closeDb(): Promise<void> {
  await db.destroy();
}

/** Run `fn` in a transaction. */
export function withTx<T>(fn: (trx: Trx) => Promise<T>): Promise<T> {
  return db.transaction(fn);
}

/**
 * Like withTx, but if `fn` throws, the work done so far is COMMITTED and the error is rethrown afterwards.
 * Only for flows whose failure must be recorded (failed logins, lockouts, bad MFA codes).
 */
export async function txCommitOnError<T>(fn: (trx: Trx) => Promise<T>): Promise<T> {
  let captured: unknown;
  let failed = false;
  const result = await db.transaction(async (trx) => {
    try {
      return await fn(trx);
    } catch (err) {
      captured = err;
      failed = true;
      return undefined as T;
    }
  });
  if (failed) throw captured;
  return result;
}

/** The identity the database needs to enforce row-level security. */
export interface ScopeCtx {
  userId: string;
  countyWide: boolean;
  departmentIds: string[];
  storeIds: string[];
}

export const APP_DB_ROLE = 'iamrs_app';
let roleWarned = false;

/**
 * Open a transaction that runs as the non-superuser `iamrs_app` role with the
 * caller's scope set as transaction-local settings. PostgreSQL row-level security
 * policies on department-scoped tables (see platform/rls.ts) read those settings,
 * so a missed filter in application code still cannot leak another department's rows.
 */
export async function withScope<T>(ctx: ScopeCtx, fn: (trx: Trx) => Promise<T>): Promise<T> {
  return db.transaction(async (trx) => {
    try {
      await trx.raw('SAVEPOINT scope_role');
      await trx.raw(`SET LOCAL ROLE ${APP_DB_ROLE}`);
    } catch (err) {
      await trx.raw('ROLLBACK TO SAVEPOINT scope_role');
      if (!roleWarned) {
        roleWarned = true;
        logger.warn({ err }, `could not SET ROLE ${APP_DB_ROLE}; row-level security is NOT enforced in this session`);
      }
    }
    await trx.raw(
      `SELECT set_config('app.user_id', ?, true),
              set_config('app.county_wide', ?, true),
              set_config('app.dept_ids', ?, true),
              set_config('app.store_ids', ?, true)`,
      [ctx.userId, String(ctx.countyWide), ctx.departmentIds.join(','), ctx.storeIds.join(',')],
    );
    return fn(trx);
  });
}
