import express, { NextFunction, Request, RequestHandler, Response, Router } from 'express';
import rateLimit from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import { z, ZodType } from 'zod';
import { config } from './config.js';
import type { Ctx, RequestMeta } from './context.js';
import { db } from './db.js';
import { sha256, stableStringify } from './crypto.js';
import { AppError, ErrorCode, forbidden, unauthorized } from './errors.js';
import { can } from '../modules/iam/permissions.js';
import { loadAuthUser } from '../modules/iam/user-loader.js';
import { findValidSession, SESSION_COOKIE, stepUpActive } from '../modules/iam/sessions.js';
import type { AuthUser } from './context.js';

// ── request meta ────────────────────────────────────────────────────────────
export function requestMeta(req: Request): RequestMeta {
  return {
    requestId: ((req as { id?: string }).id as string) ?? randomUUID(),
    ip: req.ip ?? req.socket.remoteAddress ?? '',
    userAgent: String(req.headers['user-agent'] ?? ''),
    deviceId: typeof req.headers['x-device-id'] === 'string' ? (req.headers['x-device-id'] as string) : undefined,
  };
}

export const requestId: RequestHandler = (req, res, next) => {
  const id = (typeof req.headers['x-request-id'] === 'string' && /^[\w-]{8,64}$/.test(req.headers['x-request-id'])
    ? req.headers['x-request-id']
    : randomUUID()) as string;
  (req as { id?: string }).id = id;
  res.setHeader('X-Request-Id', id);
  next();
};

/** CSRF defence in depth on top of SameSite=Strict: reject state-changing browser requests from foreign origins. */
export const originCheck: RequestHandler = (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (origin && origin !== 'null') {
    const allowed = new URL(config().APP_URL).origin;
    const host = req.headers.host ? `${req.protocol}://${req.headers.host}` : '';
    if (origin !== allowed && origin !== host && config().NODE_ENV === 'production') {
      return next(new AppError(403, 'Cross-origin request refused', ErrorCode.FORBIDDEN));
    }
  }
  next();
};

// ── auth cache ──────────────────────────────────────────────────────────────
const userCache = new Map<string, { at: number; user: AuthUser }>();
const USER_TTL_MS = 5_000;
export const invalidateUser = (userId?: string): void => {
  if (userId) userCache.delete(userId);
  else userCache.clear();
};

async function cachedUser(userId: string): Promise<AuthUser | null> {
  const hit = userCache.get(userId);
  if (hit && Date.now() - hit.at < USER_TTL_MS) return hit.user;
  const user = await loadAuthUser(db, userId);
  if (user) userCache.set(userId, { at: Date.now(), user });
  return user;
}

export async function resolveCtx(req: Request): Promise<Ctx | null> {
  const token = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
  if (!token) return null;
  const s = await findValidSession(db, token);
  if (!s) return null;
  const user = await cachedUser(s.user_id);
  if (!user || user.status !== 'active') return null;
  const c = config();
  let pending: Ctx['pending'];
  if (!s.mfa_verified) pending = user.mfaEnabled ? 'mfa' : 'mfa_enrol';
  else if (c.MFA_REQUIRED && !user.mfaEnabled) pending = 'mfa_enrol';
  else if (user.mustChangePassword) pending = 'password';
  return { ...requestMeta(req), user: { ...user, sessionId: s.id }, sessionId: s.id, stepUpValid: stepUpActive(s), pending };
}

// ── route helper + OpenAPI registry ─────────────────────────────────────────
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

export interface HandlerArgs<B, Q, P> {
  ctx: Ctx;
  body: B;
  query: Q;
  params: P;
  req: Request;
  res: Response;
}

export interface RouteSpec<B extends ZodType, Q extends ZodType, P extends ZodType> {
  method: Method;
  path: string;
  summary: string;
  tag?: string;
  /** Permission key(s). Any one suffices. Omit only for public/auth-only routes. */
  permission?: string | string[];
  /** No session needed (login, forgot password, health). */
  public?: boolean;
  /** Reachable while the session still has to pass MFA / change its password. */
  allowPending?: boolean;
  /** Requires recent MFA code / password re-entry (approvals, matrix changes, PII exports, period close). */
  stepUp?: boolean;
  /** Honour the Idempotency-Key header (all writes from the mobile app should send one). */
  idempotent?: boolean;
  rateLimit?: { windowMs: number; max: number };
  body?: B;
  query?: Q;
  params?: P;
  response?: ZodType;
  status?: number;
  handler: (a: HandlerArgs<z.infer<B>, z.infer<Q>, z.infer<P>>) => Promise<unknown> | unknown;
}

export interface RouteDoc {
  method: Method;
  path: string;
  summary: string;
  tag: string;
  permission?: string | string[];
  public?: boolean;
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
  response?: ZodType;
  status: number;
}
export const routeDocs: RouteDoc[] = [];

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const anyObj = z.object({}).passthrough();

export function route<B extends ZodType = typeof anyObj, Q extends ZodType = typeof anyObj, P extends ZodType = typeof anyObj>(
  router: Router,
  basePath: string,
  spec: RouteSpec<B, Q, P>,
): void {
  const full = `${basePath}${spec.path === '/' ? '' : spec.path}`;
  routeDocs.push({
    method: spec.method, path: full, summary: spec.summary, tag: spec.tag ?? basePath.split('/')[1] ?? 'api',
    permission: spec.permission, public: spec.public, body: spec.body, query: spec.query, params: spec.params,
    response: spec.response, status: spec.status ?? (spec.method === 'post' ? 201 : 200),
  });

  const mws: RequestHandler[] = [];
  if (spec.rateLimit && config().NODE_ENV !== 'test') {
    mws.push(rateLimit({
      windowMs: spec.rateLimit.windowMs, limit: spec.rateLimit.max, standardHeaders: 'draft-7', legacyHeaders: false,
      handler: (_req, _res, next) => next(new AppError(429, 'Too many requests. Please wait and try again.', ErrorCode.RATE_LIMITED)),
    }));
  }

  const run = async (req: Request, res: Response, next: NextFunction) => {
    try {
      let ctx: Ctx | undefined;
      if (!spec.public) {
        const c = await resolveCtx(req);
        if (!c) throw unauthorized();
        if (c.pending && !spec.allowPending) {
          if (c.pending === 'password') throw new AppError(403, 'You must change your password first', 'PASSWORD_CHANGE_REQUIRED');
          throw new AppError(403, 'Complete multi-factor authentication first', ErrorCode.MFA_REQUIRED, undefined, { pending: c.pending });
        }
        if (spec.permission) {
          const keys = Array.isArray(spec.permission) ? spec.permission : [spec.permission];
          if (!keys.some((k) => can(c.user, k))) throw forbidden();
        }
        if (spec.stepUp && !c.stepUpValid) {
          throw new AppError(401, 'Confirm your identity to continue', ErrorCode.STEP_UP_REQUIRED);
        }
        ctx = c;
        (req as { ctx?: Ctx }).ctx = c;
      }
      const body = spec.body ? spec.body.parse(req.body ?? {}) : (req.body as unknown);
      const query = spec.query ? spec.query.parse(req.query) : (req.query as unknown);
      const params = spec.params ? spec.params.parse(req.params) : (req.params as unknown);

      const idemKey = spec.idempotent && ctx ? String(req.headers['idempotency-key'] ?? '') : '';
      let reqHash = '';
      if (idemKey) {
        reqHash = sha256(`${req.method} ${req.originalUrl} ${stableStringify(body)}`);
        const prior = await db('platform.idempotency_key').where({ user_id: ctx!.user.id, key: idemKey }).first();
        if (prior) {
          if (prior.request_hash !== reqHash) throw new AppError(422, 'Idempotency-Key reused with a different request', ErrorCode.VALIDATION_ERROR);
          if (prior.status == null) throw new AppError(409, 'A request with this Idempotency-Key is still running', ErrorCode.INVALID_STATE);
          res.setHeader('Idempotent-Replay', 'true');
          res.status(prior.status).json(prior.response);
          return;
        }
        await db('platform.idempotency_key').insert({ key: idemKey, user_id: ctx!.user.id, method: req.method, path: req.originalUrl, request_hash: reqHash });
      }

      let result: unknown;
      try {
        result = await spec.handler({ ctx: ctx as Ctx, body: body as never, query: query as never, params: params as never, req, res });
      } catch (err) {
        if (idemKey) await db('platform.idempotency_key').where({ user_id: ctx!.user.id, key: idemKey }).del();
        throw err;
      }
      if (res.headersSent) return;
      const status = spec.status ?? (spec.method === 'post' ? 201 : 200);
      if (result === undefined) {
        if (idemKey) await db('platform.idempotency_key').where({ user_id: ctx!.user.id, key: idemKey }).update({ status: 204, response: null });
        res.status(204).end();
      } else {
        if (idemKey) {
          await db('platform.idempotency_key').where({ user_id: ctx!.user.id, key: idemKey })
            .update({ status, response: JSON.stringify(result) });
        }
        res.status(status).json(result);
      }
    } catch (err) {
      next(err);
    }
  };
  router[spec.method](spec.path, ...mws, run);
}

/** Bind a router and a base path so modules call `r.get('/x', {...})`. */
export function api(basePath: string, router: Router = express.Router()) {
  const bind = (method: Method) =>
    <B extends ZodType = typeof anyObj, Q extends ZodType = typeof anyObj, P extends ZodType = typeof anyObj>(
      path: string,
      spec: Omit<RouteSpec<B, Q, P>, 'method' | 'path'>,
    ) => route(router, basePath, { ...spec, method, path } as RouteSpec<B, Q, P>);
  return { router, get: bind('get'), post: bind('post'), put: bind('put'), patch: bind('patch'), delete: bind('delete') };
}

export function buildOpenApi(): Record<string, unknown> {
  const schemaOf = (s?: ZodType) => {
    if (!s) return undefined;
    try {
      return z.toJSONSchema(s, { unrepresentable: 'any', io: 'input' });
    } catch {
      return {};
    }
  };
  const paths: Record<string, Record<string, unknown>> = {};
  for (const r of routeDocs) {
    const p = r.path.replace(/:(\w+)/g, '{$1}');
    const params = [...r.path.matchAll(/:(\w+)/g)].map((m) => ({ name: m[1], in: 'path', required: true, schema: { type: 'string' } }));
    const q = schemaOf(r.query) as { properties?: Record<string, unknown>; required?: string[] } | undefined;
    const queryParams = Object.entries(q?.properties ?? {}).map(([name, schema]) => ({
      name, in: 'query', required: q?.required?.includes(name) ?? false, schema,
    }));
    (paths[p] ??= {})[r.method] = {
      summary: r.summary,
      tags: [r.tag],
      parameters: [...params, ...queryParams],
      ...(r.body ? { requestBody: { required: true, content: { 'application/json': { schema: schemaOf(r.body) } } } } : {}),
      security: r.public ? [] : [{ cookieAuth: [] }],
      'x-permission': r.permission,
      responses: {
        [String(r.status)]: { description: 'OK', ...(r.response ? { content: { 'application/json': { schema: schemaOf(r.response) } } } : {}) },
        default: { description: 'Problem (RFC 7807)', content: { 'application/problem+json': { schema: { $ref: '#/components/schemas/Problem' } } } },
      },
    };
  }
  return {
    openapi: '3.1.0',
    info: { title: 'Kisumu County IAMRS API', version: '1.0.0', description: 'Integrated Asset Register & Management System. Errors are RFC 7807 problem+json.' },
    servers: [{ url: '/api/v1' }],
    paths,
    components: {
      securitySchemes: { cookieAuth: { type: 'apiKey', in: 'cookie', name: 'iamrs_session' } },
      schemas: {
        Problem: {
          type: 'object',
          properties: {
            type: { type: 'string' }, title: { type: 'string' }, status: { type: 'integer' }, detail: { type: 'string' },
            code: { type: 'string' }, instance: { type: 'string' }, request_id: { type: 'string' },
            errors: { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, message: { type: 'string' } } } },
          },
        },
      },
    },
  };
}
