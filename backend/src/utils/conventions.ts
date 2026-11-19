/**
 * KatIMS — Shared Coding Conventions
 * ─────────────────────────────────────────────────────────────────────────────
 * This file is the single source of truth for:
 *   1. ID format
 *   2. Money (currency) handling
 *   3. Date handling
 *   4. Row versioning
 *   5. API error response format
 *
 * Every module must import from here instead of inventing its own approach.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';

// ─── 1. IDs ──────────────────────────────────────────────────────────────────
//
// All primary keys are UUID v4 strings.
// Never use auto-increment integers as public-facing IDs.
//
// Example:  "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
//
// Usage:
//   const id = newId();
//
export const newId = (): string => uuidv4();

// ─── 2. Money ────────────────────────────────────────────────────────────────
//
// Money is stored in the database as INTEGER (whole KES — no decimals).
// Never use JavaScript floats for currency (0.1 + 0.2 !== 0.3).
//
// Rule:  store KES 350,000  as  350000  (integer)
//        store KES 1,500.50 as  1501    (round up — no fractions in KES)
//
// Usage:
//   const stored   = moneyToInt(350000);     // → 350000  (store this in DB)
//   const display  = moneyToDisplay(350000); // → "350,000" (show this in UI)
//
export const moneyToInt = (amount: number): number => Math.round(amount);

export const moneyToDisplay = (amount: number): string =>
  new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: 'KES',
    minimumFractionDigits: 0,
  }).format(amount);

// ─── 3. Dates ────────────────────────────────────────────────────────────────
//
// All dates are stored in UTC in the database.
// All dates are returned as ISO 8601 strings in API responses.
//
// Rule:  never store local time strings like "15/01/2024"
//        always store/return  "2024-01-15T10:30:00.000Z"
//
// Usage:
//   const now      = nowUtc();                        // current UTC timestamp
//   const iso      = toIso(someDate);                 // Date → ISO string
//   const parsed   = parseDate("2024-01-15");         // string → Date (UTC)
//
export const nowUtc = (): Date => new Date();

export const toIso = (date: Date | string | null | undefined): string | null => {
  if (!date) return null;
  return new Date(date).toISOString();
};

export const parseDate = (dateStr: string): Date => {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) {
    throw new Error(`Invalid date string: "${dateStr}"`);
  }
  return d;
};

// ─── 4. Row Versioning ───────────────────────────────────────────────────────
//
// Every table that can be edited concurrently must have a `row_version` column.
// When you update a row, you must pass the version you last read.
// If the DB version has moved on, the update is rejected (someone else edited it).
//
// Database column:
//   row_version  INTEGER  NOT NULL  DEFAULT 1
//
// Usage in service:
//   await assertRowVersion('requisitions', id, clientVersion);
//   await db('requisitions').where({ id }).update({ ..., row_version: db.raw('row_version + 1') });
//
// Usage in controller (get version from request body):
//   const { row_version } = req.body;
//
export const assertRowVersion = async (
  db: any,
  table: string,
  id: string,
  clientVersion: number
): Promise<void> => {
  const row = await db(table).where({ id }).select('row_version').first();
  if (!row) {
    throw { status: 404, message: `${table} record not found` };
  }
  if (row.row_version !== clientVersion) {
    throw {
      status: 409,
      message: 'This record was modified by someone else. Please refresh and try again.',
      code: 'VERSION_CONFLICT',
    };
  }
};

// ─── 5. API Error Format ─────────────────────────────────────────────────────
//
// Every error response from the API must look exactly like this:
//
//   {
//     "error":   "Human-readable message",
//     "code":    "MACHINE_READABLE_CODE",   ← optional but recommended
//     "details": { ... }                    ← optional, for validation errors
//   }
//
// Never return:  { "message": "..." }   or   { "msg": "..." }
// Always return: { "error": "..." }
//
// Usage in controllers:
//   return sendError(res, 400, 'Item description is required', 'VALIDATION_ERROR');
//   return sendError(res, 404, 'Requisition not found',        'NOT_FOUND');
//   return sendError(res, 403, 'Access denied',                'FORBIDDEN');
//   return sendError(res, 409, 'Version conflict',             'VERSION_CONFLICT');
//   return sendError(res, 500, 'Something went wrong');
//
export const sendError = (
  res: Response,
  status: number,
  message: string,
  code?: string,
  details?: Record<string, any>
): Response => {
  return res.status(status).json({
    error: message,
    ...(code    && { code }),
    ...(details && { details }),
  });
};

//
// Usage for success responses:
//   return sendSuccess(res, 201, { requisition }, 'Requisition created');
//   return sendSuccess(res, 200, { projects });
//
export const sendSuccess = (
  res: Response,
  status: number,
  data: Record<string, any>,
  message?: string
): Response => {
  return res.status(status).json({
    ...(message && { message }),
    ...data,
  });
};

// ─── Common Error Codes ───────────────────────────────────────────────────────
//
// Use these constants instead of typing raw strings, to avoid typos.
//
export const ErrorCode = {
  NOT_FOUND:        'NOT_FOUND',
  FORBIDDEN:        'FORBIDDEN',
  UNAUTHORIZED:     'UNAUTHORIZED',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  VERSION_CONFLICT: 'VERSION_CONFLICT',
  ALREADY_EXISTS:   'ALREADY_EXISTS',
  INTERNAL_ERROR:   'INTERNAL_ERROR',
} as const;

export type ErrorCodeType = typeof ErrorCode[keyof typeof ErrorCode];
