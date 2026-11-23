/**
 * Shared coding conventions (Developer Guide §9, §16). Single source of truth for:
 *   1. IDs        — UUID v4
 *   2. Money      — decimal strings, numeric(18,2), ROUND_HALF_UP  (changed from PR #1)
 *   3. Dates      — UTC / ISO 8601
 *   4. Row version— optimistic locking, stale write = 409
 *   5. Errors     — RFC 7807 problem+json (still carries legacy `error` + `code`)
 */
import type { Response } from 'express';
import { Decimal } from 'decimal.js';
import { v4 as uuidv4 } from 'uuid';
import { AppError, ErrorCode, sendProblem } from '../platform/errors.js';

export { ErrorCode } from '../platform/errors.js';
export type { ErrorCodeType } from '../platform/errors.js';

// ─── 1. IDs ──────────────────────────────────────────────────────────────────
export const newId = (): string => uuidv4();

// ─── 2. Money ────────────────────────────────────────────────────────────────
// Never use JS floats for money. Amounts travel as decimal STRINGS ("120000.00"),
// are stored as numeric(18,2) (unit costs numeric(18,4), quantities numeric(18,3))
// and are computed with decimal.js. Rounding is ROUND_HALF_UP at posting time.
Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export type MoneyInput = string | number | Decimal;
export const D = (v: MoneyInput): Decimal => new Decimal(v);

/** Round to 2 dp (KES) and return as a string for the API / numeric(18,2) column. */
/**
 * A DATE column as YYYY-MM-DD. node-pg parses DATE as LOCAL midnight, so format from the local parts:
 * toISOString() would show the day before in a timezone ahead of UTC (Nairobi, UTC+3).
 */
export const dayOf = (v: unknown): string => {
  if (!v) return '—';
  if (typeof v === 'string') return v.slice(0, 10);
  const d = v as Date;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const money = (v: MoneyInput): string => D(v).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
/** Unit cost / MAC: numeric(18,4). */
export const unitCost = (v: MoneyInput): string => D(v).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
/** Quantity: numeric(18,3). */
export const quantity = (v: MoneyInput): string => D(v).toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toFixed(3);

export const addMoney = (...vs: MoneyInput[]): string => money(vs.reduce<Decimal>((a, b) => a.plus(b), D(0)));
export const subMoney = (a: MoneyInput, b: MoneyInput): string => money(D(a).minus(b));
export const mulMoney = (a: MoneyInput, b: MoneyInput): string => money(D(a).times(b));
export const divMoney = (a: MoneyInput, b: MoneyInput): string => money(D(a).div(b));
export const cmpMoney = (a: MoneyInput, b: MoneyInput): -1 | 0 | 1 => D(a).comparedTo(b) as -1 | 0 | 1;

export const moneyToDisplay = (amount: MoneyInput): string =>
  new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', minimumFractionDigits: 2 }).format(
    D(amount).toDecimalPlaces(2).toNumber(),
  );

/** @deprecated PR #1 stored whole shillings. Money now keeps 2 dp; this returns a 2-dp number. Use `money()`. */
export const moneyToInt = (amount: number): number => D(amount).toDecimalPlaces(2).toNumber();

// ─── 3. Dates ────────────────────────────────────────────────────────────────
export const nowUtc = (): Date => new Date();

export const toIso = (date: Date | string | null | undefined): string | null => {
  if (!date) return null;
  return new Date(date).toISOString();
};

export const parseDate = (dateStr: string): Date => {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) throw new AppError(400, `Invalid date string: "${dateStr}"`, ErrorCode.VALIDATION_ERROR);
  return d;
};

/** "2026-12-05 14:30 EAT": a moment as wall-clock time in Kisumu, for text people read (notifications, emails). */
export const eatStamp = (d: Date | string): string =>
  `${new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(d))} EAT`;

/** yyyy-mm-dd in UTC, for `date` columns. */
export const toDateOnly = (d: Date | string): string => new Date(d).toISOString().slice(0, 10);

// ─── 4. Row versioning ───────────────────────────────────────────────────────
// Every editable table has `row_version integer not null default 1`.
// Update with: `.where({ id, row_version: clientVersion }).update({ ..., row_version: db.raw('row_version + 1') })`
// then call `expectUpdated(count)`; or use assertRowVersion() before the write.
export const assertRowVersion = async (
  db: any,
  table: string,
  id: string,
  clientVersion: number,
): Promise<void> => {
  const row = await db(table).where({ id }).select('row_version').first();
  if (!row) throw new AppError(404, `${table} record not found`, ErrorCode.NOT_FOUND);
  if (row.row_version !== clientVersion) {
    throw new AppError(
      409,
      'This record was modified by someone else. Please refresh and try again.',
      ErrorCode.VERSION_CONFLICT,
    );
  }
};

/** Use after `update().where({id,row_version})`: 0 rows means a stale version. */
export const expectUpdated = (count: number): void => {
  if (count === 0) {
    throw new AppError(409, 'This record was modified by someone else. Please refresh and try again.', ErrorCode.VERSION_CONFLICT);
  }
};

// ─── 5. API errors ───────────────────────────────────────────────────────────
// Throw AppError (or helpers in platform/errors.ts) from handlers; the error
// middleware renders application/problem+json. sendError is kept for PR #1 callers.
export const sendError = (
  res: Response,
  status: number,
  message: string,
  code: string = ErrorCode.INTERNAL_ERROR,
  details?: Record<string, unknown>,
): Response => sendProblem(res, undefined, status, message, code, undefined, details ? { details } : undefined);

export const sendSuccess = (
  res: Response,
  status: number,
  data: Record<string, unknown>,
  message?: string,
): Response => res.status(status).json({ ...(message && { message }), ...data });
