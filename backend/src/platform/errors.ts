import type { ErrorRequestHandler, Request, Response } from 'express';
import { ZodError } from 'zod';
import { logger } from './logger.js';

/** Machine-readable error codes (RFC 7807 `code` extension). */
export const ErrorCode = {
  NOT_FOUND: 'NOT_FOUND',
  FORBIDDEN: 'FORBIDDEN',
  UNAUTHORIZED: 'UNAUTHORIZED',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  VERSION_CONFLICT: 'VERSION_CONFLICT',
  ALREADY_EXISTS: 'ALREADY_EXISTS',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  SOD_VIOLATION: 'SOD_VIOLATION',
  PERIOD_CLOSED: 'PERIOD_CLOSED',
  INVALID_STATE: 'INVALID_STATE',
  MFA_REQUIRED: 'MFA_REQUIRED',
  STEP_UP_REQUIRED: 'STEP_UP_REQUIRED',
  RATE_LIMITED: 'RATE_LIMITED',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  PASSWORD_POLICY: 'PASSWORD_POLICY',
} as const;
export type ErrorCodeType = (typeof ErrorCode)[keyof typeof ErrorCode];

export interface FieldError {
  field: string;
  message: string;
}

export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string = ErrorCode.INTERNAL_ERROR,
    public errors?: FieldError[],
    public extra?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const notFound = (what = 'Resource') => new AppError(404, `${what} not found`, ErrorCode.NOT_FOUND);
export const forbidden = (msg = 'You do not have permission to do this') => new AppError(403, msg, ErrorCode.FORBIDDEN);
export const unauthorized = (msg = 'Authentication required') => new AppError(401, msg, ErrorCode.UNAUTHORIZED);
export const badRequest = (msg: string, errors?: FieldError[]) =>
  new AppError(400, msg, ErrorCode.VALIDATION_ERROR, errors);
export const conflict = (msg: string, code: string = ErrorCode.ALREADY_EXISTS) => new AppError(409, msg, code);
export const invalidState = (msg: string) => new AppError(409, msg, ErrorCode.INVALID_STATE);
export const sodViolation = (msg: string) => new AppError(403, msg, ErrorCode.SOD_VIOLATION);

const TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  413: 'Payload Too Large',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
};

/** RFC 7807 problem+json. Also carries legacy `error` for the PR #1 convention. */
export function sendProblem(
  res: Response,
  req: Request | undefined,
  status: number,
  detail: string,
  code: string,
  errors?: FieldError[],
  extra?: Record<string, unknown>,
): Response {
  const body = {
    type: `about:blank`,
    title: TITLES[status] ?? 'Error',
    status,
    detail,
    code,
    ...(req ? { instance: req.originalUrl.split('?')[0], request_id: (req as { id?: string }).id } : {}),
    ...(errors?.length ? { errors } : {}),
    ...extra,
    // legacy field kept so code written against PR #1's `{ error, code }` keeps working
    error: detail,
  };
  return res.status(status).type('application/problem+json').json(body);
}

export function zodToFieldErrors(err: ZodError): FieldError[] {
  return err.issues.map((i) => ({ field: i.path.join('.') || '(root)', message: i.message }));
}

/** Postgres error → AppError where we can say something useful. */
function fromPg(err: { code?: string; constraint?: string; detail?: string }): AppError | undefined {
  switch (err.code) {
    case '23505':
      return new AppError(409, `Already exists (${err.constraint ?? 'duplicate'})`, ErrorCode.ALREADY_EXISTS, undefined, {
        constraint: err.constraint,
      });
    case '23503':
      return new AppError(409, `Referenced record is missing or in use (${err.constraint ?? 'fk'})`, ErrorCode.INVALID_STATE);
    case '23514':
      return new AppError(422, `Value rejected by a database rule (${err.constraint ?? 'check'})`, ErrorCode.VALIDATION_ERROR);
    case '22P02':
      return new AppError(400, 'Invalid value format', ErrorCode.VALIDATION_ERROR);
    case 'P0001':
      return new AppError(409, (err as { message?: string }).message ?? 'Operation refused', ErrorCode.INVALID_STATE);
    default:
      return undefined;
  }
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (res.headersSent) return;
  if (err instanceof AppError) {
    sendProblem(res, req, err.status, err.message, err.code, err.errors, err.extra);
    return;
  }
  if (err instanceof ZodError) {
    sendProblem(res, req, 400, 'Validation failed', ErrorCode.VALIDATION_ERROR, zodToFieldErrors(err));
    return;
  }
  // body-parser and multer style errors
  if (typeof err?.status === 'number' && err.status >= 400 && err.status < 500 && err.expose !== false) {
    sendProblem(res, req, err.status, err.message ?? 'Bad request', err.status === 413 ? 'PAYLOAD_TOO_LARGE' : ErrorCode.VALIDATION_ERROR);
    return;
  }
  const pg = fromPg(err ?? {});
  if (pg) {
    sendProblem(res, req, pg.status, pg.message, pg.code, undefined, pg.extra);
    return;
  }
  logger.error({ err, path: req.originalUrl }, 'unhandled error');
  sendProblem(res, req, 500, 'Something went wrong', ErrorCode.INTERNAL_ERROR);
};
