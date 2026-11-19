# Architecture

```
browser ──https──▶ Next.js :3000 ──/api/*──▶ Express API :4000 ──▶ PostgreSQL (PostGIS, pg_trgm)
                                              └─ worker (pg-boss jobs)  └─ object storage (S3 or disk)
```
One image, `docker/start.mjs` supervises the processes (`ROLE=all|web|api|worker`). Same origin means the HttpOnly
SameSite=Strict session cookie is first-party and there is no CORS.

## Backend layout (`backend/src`)
- `platform/` config (zod-validated env), db (+`withScope` row-level security), errors (RFC 7807), http (route helper, OpenAPI, idempotency), jobs, storage, crypto.
- `modules/<name>/` one folder per module with its own `migrations/`; modules talk only through exported service functions.
- `contracts/` roles, permission catalogue + default matrix, default workflow routes (shared with the UI by value).
- `middleware/permissions.ts`, `services/workflow.ts`, `utils/conventions.ts` keep the PR #1 import paths and names stable for Developers B and C.

## Rules the platform enforces
1. Permission **key** + **scope** + record **state** are checked on every endpoint (`route({ permission })`, `can(user, key, { departmentId })`); PostgreSQL RLS (`withScope`, `enableDeptRls`) is the backstop.
2. Money is `numeric(18,2)` carried as decimal strings (`utils/conventions.ts`), ROUND_HALF_UP. Never floats.
3. Ledgers and audit are append-only (`guard_insert_only` trigger); corrections are reversal/amendment documents.
4. Approval routes are rows, versioned; in-flight documents keep their version. The initiator and anyone who acted in the cycle cannot approve (SoD).
5. Numbers (documents, asset codes) are gap-free: taken inside the posting transaction.
6. Periods: posting into a closed period is refused; soft-closed is AMU only.
7. Every list is a *dataset*; every export is the same query as the screen, scope-filtered, logged and audited.
8. Writes accept `Idempotency-Key`; updates carry `row_version` (stale = 409).

## Environments
local (compose) · dev/staging (same image, real secrets) · production (County hosting decision pending) — see `deploy/README.md`.
