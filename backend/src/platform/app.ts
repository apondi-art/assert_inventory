import express, { Router } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { config } from './config.js';
import { db } from './db.js';
import { AppError, ErrorCode, errorHandler, notFound } from './errors.js';
import { buildOpenApi, originCheck, requestId, routeDocs } from './http.js';
import { logger } from './logger.js';
import { blobStore } from './storage.js';
import { authRouter } from '../modules/iam/auth.routes.js';
import { iamRouter, usersRouter } from '../modules/iam/users.routes.js';
import { coreRouter } from '../modules/core/core.routes.js';
import { workflowRouter } from '../modules/workflow/routes.js';
import { auditRouter } from '../modules/audit/routes.js';
import { notificationsRouter } from '../modules/notifications/routes.js';
import { attachmentsRouter, filesRouter } from '../modules/files/routes.js';
import { reportingRouter } from '../modules/reporting/routes.js';
import { importsRouter } from '../modules/imports/routes.js';

/** Routers owned by Dev B / Dev C register here: `mountModule('/assets', assetsRouter)`. */
const extra: { path: string; router: Router }[] = [];
export const mountModule = (path: string, router: Router): void => void extra.push({ path, router });

export function createApp(): express.Express {
  const app = express();
  const c = config();
  app.disable('x-powered-by');
  // In production (Render, Fly, etc.) the app sits behind a load-balancer: trust one
  // upstream proxy hop so req.ip and req.secure reflect the real client, not the LB.
  app.set('trust proxy', c.NODE_ENV === 'production' ? 1 : 'loopback, linklocal, uniquelocal');

  app.use(requestId);
  app.use(pinoHttp({ logger, genReqId: (req) => (req as { id?: string }).id ?? '', autoLogging: { ignore: (req) => req.url === '/api/health' } }));
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }, crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  // liveness / readiness (public, no data)
  app.get('/api/health', (_req, res) => void res.json({ status: 'ok' }));
  app.get('/api/ready', async (_req, res) => {
    const checks: Record<string, string> = {};
    try { await db.raw('select 1'); checks.database = 'ok'; } catch { checks.database = 'down'; }
    try { await blobStore().ping(); checks.storage = 'ok'; } catch { checks.storage = 'down'; }
    const ok = Object.values(checks).every((v) => v === 'ok');
    res.status(ok ? 200 : 503).json({ status: ok ? 'ready' : 'degraded', checks });
  });

  const v1 = express.Router();
  v1.use(originCheck);
  if (c.NODE_ENV !== 'test') v1.use(rateLimit({ windowMs: 60_000, limit: 900, standardHeaders: 'draft-7', legacyHeaders: false, handler: (_q, _r, next) => next(new AppError(429, 'Too many requests', ErrorCode.RATE_LIMITED)) }));
  v1.use('/auth', authRouter);
  v1.use('/users', usersRouter);
  v1.use('/iam', iamRouter);
  v1.use('/core', coreRouter);
  v1.use('/workflow', workflowRouter);
  v1.use('/audit', auditRouter);
  v1.use('/notifications', notificationsRouter);
  v1.use('/files', filesRouter);
  v1.use('/attachments', attachmentsRouter);
  v1.use('/reporting', reportingRouter);
  v1.use('/imports', importsRouter);
  for (const m of extra) v1.use(m.path, m.router);
  v1.get('/openapi.json', (_req, res) => void res.json(buildOpenApi()));
  v1.get('/_routes', (_req, res) => void res.json(routeDocs.map((r) => `${r.method.toUpperCase()} ${r.path}`)));
  v1.use((_req, _res, next) => next(notFound('Endpoint')));
  app.use('/api/v1', v1);

  // API docs page (own CSP so the viewer script can load)
  app.get('/api/docs', (_req, res) => {
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src https://cdn.jsdelivr.net 'unsafe-inline'; style-src 'unsafe-inline' https://cdn.jsdelivr.net; img-src data: https:; connect-src 'self'; font-src https://cdn.jsdelivr.net");
    res.type('html').send(`<!doctype html><html><head><meta charset="utf-8"><title>IAMRS API</title><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="app"></div><script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.25.0"></script><script>Scalar.createApiReference('#app',{url:'/api/v1/openapi.json'})</script></body></html>`);
  });

  app.use((_req, _res, next) => next(notFound('Endpoint')));
  app.use(errorHandler);
  return app;
}
