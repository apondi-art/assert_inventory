# Deployment Guide — Vercel + Supabase + Render

This guide covers the production deployment of Kisumu IAMRS split across three platforms
and the ongoing migration workflow for future development.

---

## Architecture Overview

```
Browser
  │  HTTPS → yourapp.vercel.app/api/*
  ▼
Vercel  (Next.js frontend)
  │  Server-side rewrite → kisumu-iamrs-api.onrender.com/api/*
  ▼
Render  (Express backend)
  │  Knex/pg direct connection
  ▼
Supabase  (PostgreSQL 16)
```

The Next.js rewrite in `frontend/next.config.ts` proxies every `/api/*` request
server-side to Render. The browser only ever talks to the Vercel domain — no CORS is
needed and session cookies stay first-party.

---

## Part 1 — Supabase (Database)

### 1.1 Create a project

1. Go to <https://supabase.com> → **New project**
2. Choose a region geographically close to your Render region (see Part 2)
3. Set a strong database password — save it, you will need it

### 1.2 Enable required extensions

Navigate to **Database → Extensions** and enable all four:

| Extension  | Why |
|------------|-----|
| `pgcrypto` | UUID generation, `gen_random_uuid()` |
| `pg_trgm`  | Full-text trigram search |
| `citext`   | Case-insensitive email/name columns |
| `postgis`  | Land polygon / GPS features (optional but wired in migration) |

> The migration handles `postgis` gracefully with an exception block — if it is not
> enabled it logs a notice and continues. Enable it now to avoid issues later.

### 1.3 Collect the connection string

Go to **Project Settings → Database → Connection string** and copy the **Session pooler** URI:

| Use | Tab to copy | Notes |
|-----|-------------|-------|
| **App runtime + migrations** (Render backend) | **Session pooler** | Port 5432, host `aws-0-xx.pooler.supabase.com`. Works for both the running app and the pre-deploy migration command. Supports `SET LOCAL ROLE` needed by RLS. |

The string looks like:
```
postgresql://postgres.[ref]:[password]@aws-0-xx.pooler.supabase.com:5432/postgres
```

> **Never use the Transaction pooler (port 6543)** for this app. Transaction pooler
> resets the database role after each statement, which breaks the `SET LOCAL ROLE
> iamrs_app` RLS enforcement in `withScope()`.

> **Direct connection (`db.<ref>.supabase.co`)** is IPv6-only on Supabase without the
> paid IPv4 add-on. Render has no outbound IPv6, so direct connections will fail unless
> you have that add-on. Use the session pooler (above) for all Render traffic.

### 1.4 The `iamrs_app` role

The baseline migration creates an `iamrs_app` non-login role and grants it to your
database user. Supabase's `postgres` user has permission to do this — it will work
without manual intervention. After the first migration run you will see the role in
**Database → Roles** in the Supabase dashboard.

---

## Part 2 — Render (Backend)

### 2.1 Create a Web Service

1. Go to <https://render.com> → **New → Web Service**
2. Connect your GitHub repository
3. Fill in the service settings:

| Field | Value |
|-------|-------|
| **Name** | `kisumu-iamrs-api` |
| **Region** | Closest to your Supabase region |
| **Branch** | `main` |
| **Root directory** | `backend` |
| **Runtime** | Node |
| **Node version** | `22` (set env var `NODE_VERSION=22`) |
| **Build command** | `npm ci --include=dev && npm run build` |
| **Start command** | `npm run start` |
| **Health check path** | `/api/health` |
| **Plan** | Starter ($7/mo) minimum — the free tier sleeps after 15 min of inactivity |

> **Why `--include=dev`?** `NODE_ENV=production` causes plain `npm ci` to skip
> `devDependencies`. `typescript` is a devDependency, so `tsc` (called by `npm run build`)
> would not be found. `--include=dev` installs everything needed for the build while
> still running in production mode.

### 2.2 Pre-deploy migration command

This is the most important setting for safe deployments. It runs migrations **before**
new code goes live so the database schema is always ahead of or equal to the running
code.

In **Settings → Deploy → Pre-deploy command**:

```
node dist/cli/migrate.js
```

Render will:
1. Build the new code
2. Run the pre-deploy command (migrations) against the database
3. Swap traffic to the new instance only if migrations succeed
4. Keep the old instance running if migrations fail

### 2.3 Environment variables

In **Environment**, add all of the following:

| Variable | Value | Notes |
|----------|-------|-------|
| `NODE_ENV` | `production` | |
| `NODE_VERSION` | `22` | Pins Render's Node runtime to match dev/CI |
| `PORT` | `4000` | Render routes external traffic to this port |
| `DATABASE_URL` | `<session pooler URI from §1.3>` | Use the **Session pooler** (port 5432, `aws-0-xx.pooler.supabase.com`). Works for both the app and the pre-deploy migration command. |
| `DB_SSL` | `true` | Required by Supabase |
| `DB_POOL_MAX` | `5` | Supabase free tier allows 60 direct / 200 session connections. Keep low if you scale to multiple instances. |
| `SESSION_SECRET` | *(generate)* | `openssl rand -hex 32` — startup fails in production without this. Safe to let Render auto-generate; rotating it only logs users out. |
| `QR_HMAC_SECRET` | *(generate once, store safely)* | `openssl rand -hex 32` — **do not let Render regenerate this**. If regenerated, every printed QR label fails verification. |
| `FIELD_ENCRYPTION_KEY` | *(generate once, store safely)* | `openssl rand -hex 32` — **do not change after first deploy** without a re-encryption migration. If regenerated, all encrypted columns become unreadable. |
| `APP_URL` | `https://your-app.vercel.app` | Set after Vercel deploy; update again if you add a custom domain |
| `MIGRATE_ON_START` | `false` | Pre-deploy command handles migrations |
| `SEED` | `reference` | Loads reference data on first boot; safe to leave on (seeds are idempotent) |
| `ADMIN_EMAIL` | `your@email.com` | First admin account — only created once |
| `ADMIN_PASSWORD` | *(strong password)* | Change after first login |
| `ADMIN_NAME` | `Head of AMU` | |
| `STORAGE_DRIVER` | `s3` | Recommended for production (see note below) |
| `S3_ENDPOINT` | *(endpoint URL)* | Supabase Storage, AWS S3, Cloudflare R2, etc. Omit for real AWS S3. |
| `S3_REGION` | `auto` | Use `auto` for Supabase Storage / Cloudflare R2 / Tigris. Use the actual region name (e.g. `us-east-1`) for AWS S3. |
| `S3_BUCKET` | `iamrs` | |
| `S3_ACCESS_KEY` | *(key)* | |
| `S3_SECRET_KEY` | *(secret)* | |
| `S3_FORCE_PATH_STYLE` | `true` | `true` for Supabase / MinIO / R2. Set `false` for real AWS S3. |
| `SMTP_URL` | `smtps://user:pass@smtp.host:465` | Optional; without it emails are logged to stdout only |
| `MAIL_FROM` | `Kisumu County IAMRS <noreply@kisumu.go.ke>` | Optional; update to match your domain |

> **File storage**: Render's ephemeral disk does not survive service migrations. For
> production, use an S3-compatible service. Supabase Storage, Cloudflare R2 (free tier),
> and AWS S3 all work. Set `STORAGE_DRIVER=s3` and the S3 vars accordingly. For Supabase
> Storage, get the S3-compatible endpoint from **Project Settings → Storage**.

### 2.4 First deploy

1. Click **Deploy** (or push to `main`)
2. Watch the build log — `npm run build` takes ~2 minutes
3. The pre-deploy command runs — you will see migration names printed in the log
4. After the first deploy, the backend logs should show:

   ```
   API listening  port=4000  env=production
   ```

5. Verify: `curl https://kisumu-iamrs-api.onrender.com/api/health` → `{"status":"ok"}`

---

## Part 3 — Vercel (Frontend)

### 3.1 Import the project

1. Go to <https://vercel.com> → **Add New → Project**
2. Import your GitHub repository
3. Vercel auto-detects Next.js — accept all defaults

### 3.2 Set the root directory

During import, set **Root Directory** to `frontend`.

### 3.3 Environment variables

| Variable | Value | Scope |
|----------|-------|-------|
| `API_INTERNAL_URL` | `https://kisumu-iamrs-api.onrender.com` | Production + Preview |
| `NEXT_TELEMETRY_DISABLED` | `1` | Optional |

> `API_INTERNAL_URL` is a **build-time** variable read by `next.config.ts` to configure
> the rewrite destination. If the Render URL changes, redeploy Vercel.

### 3.4 Deploy

Click **Deploy**. The build takes ~3 minutes. When done:

1. Visit `https://your-app.vercel.app`
2. You should see the IAMRS login page
3. Log in with the `ADMIN_EMAIL` / `ADMIN_PASSWORD` set in Render

### 3.5 Update APP_URL on Render

Go back to Render → **Environment** and update:

```
APP_URL = https://your-app.vercel.app
```

Save and redeploy. This is needed for:
- CSRF origin check (browser `Origin` header is compared against `APP_URL`)
- Email links pointing back to the correct frontend URL

### 3.6 Vercel preview deployments and CSRF

Every pull request on Vercel gets a unique preview URL such as
`kisumu-iamrs-git-feat-x.vercel.app`. The backend's `originCheck` middleware compares
the browser's `Origin` header against `APP_URL` (the production Vercel URL). Preview
URLs never match, so every `POST`/`PUT`/`PATCH`/`DELETE` from a preview deploy returns
`403 Forbidden`.

**Options:**

| Option | Trade-off |
|--------|-----------|
| Accept it — preview URLs return 403 on every POST/PUT/PATCH/DELETE, so only the login page is viewable (you cannot sign in) | Zero effort; most common choice for visual-only review |
| Point preview deploys at a **fixed** staging Render service with `APP_URL` set to exactly one fixed staging alias (e.g. `https://staging.vercel.app`) | Full-stack preview for that one alias; `originCheck` does exact-string matching so a domain pattern cannot work — a code change (origin allow-list) is required to cover multiple preview URLs |
| Temporarily set `NODE_ENV=development` on a staging Render service | Skips the origin check, **but also** skips the startup check that rejects dev-only secrets and switches cookies to non-Secure — real production secrets must still be set manually, or the service is insecure |

For this project the simplest approach is option 1: treat Vercel previews as visual
review only and do full integration testing against the production or staging URL.

### 3.7 Custom domain (optional)

1. **Vercel**: Settings → Domains → add `app.yourdomain.go.ke` → follow DNS instructions
2. **Render**: Settings → Custom Domains → add `api.yourdomain.go.ke` (optional)
3. Update `APP_URL` on Render to `https://app.yourdomain.go.ke`
4. Redeploy Render

---

## Part 4 — Verification Checklist

After both services are live, verify these in order:

```bash
# 1. Backend health (direct)
curl https://kisumu-iamrs-api.onrender.com/api/health
# → {"status":"ok"}

# 2. Backend readiness (checks DB + storage)
curl https://kisumu-iamrs-api.onrender.com/api/ready
# → {"status":"ready","checks":{"database":"ok","storage":"ok"}}

# 3. Frontend health (proxied through Vercel — proves the rewrite works)
curl https://your-app.vercel.app/api/health
# → {"status":"ok"}
```

In the browser:
- [ ] Login page loads
- [ ] Login with admin credentials works
- [ ] MFA enrollment prompt appears (`MFA_REQUIRED=true` by default)
- [ ] Dashboard loads after MFA setup
- [ ] File upload works (tests S3 storage)
- [ ] Asset create/edit works

---

## Part 5 — Future Migrations

### 5.1 Naming rules (enforced by CI)

Every new migration file must have a filename that sorts lexicographically **after**
every existing migration. The migration runner refuses to run if a pending migration
sorts before the newest applied one. CI also checks this on every pull request via
`scripts/check-migration-order.sh`.

Current convention: `YYYYMMDD_NNNN_descriptive_name.ts`

The last shipped migration is `20261222_2000_schema_usage_grants.ts`, so all new
migrations must sort after that name.

```bash
# Example: adding an asset condition column
backend/src/modules/assets/migrations/20270101_1000_asset_condition.ts
```

If multiple developers add migrations in the same sprint, coordinate names so they
do not collide — each developer uses a different `NNNN` sequence number for the same
date.

### 5.2 Write the migration

```ts
// backend/src/modules/assets/migrations/20270101_1000_asset_condition.ts
import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE core.asset
    ADD COLUMN condition text CHECK (condition IN ('excellent','good','fair','poor','disposed'))
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE core.asset DROP COLUMN condition`);
}
```

Always write a `down()` function. It is used by `db:reset` in local dev and by
emergency rollbacks.

### 5.3 Test locally before pushing

```bash
# Start the local dev database (run from repo root)
npm run db:up

# Apply all pending migrations
cd backend && npm run migrate

# Confirm it applied (should print "Already up to date")
npm run migrate

# Test the rollback works (still inside backend/)
npm run migrate -- rollback

# Full reset if needed — go back to root first so db:nuke and db:up are found
cd .. && npm run db:nuke && npm run db:up && cd backend && npm run migrate
```

### 5.4 Push to production

```bash
git push origin main
```

Render's pipeline:

1. Builds the new code
2. Runs `node dist/cli/migrate.js` (pre-deploy command)
3. Swaps traffic to the new instance
4. If the migration fails: keeps the old instance running and marks the deploy failed

Fix the migration and push again. Your database is unchanged on failure.

### 5.5 Emergency rollback

If a migration was applied but the new code has a critical bug:

```bash
# 1. Roll back the DB schema FIRST (before reverting the code).
#    Open the Render shell (Service → Shell) on the CURRENT, still-running build and run:
DATABASE_URL="<session pooler URI from §1.3>" node dist/cli/migrate.js rollback
# This runs the down() function of the last batch while the migration file still exists.

# 2. Only after the rollback succeeds, revert the commit and push.
#    Render's pre-deploy migrate.js will now find nothing to apply.
git revert HEAD --no-edit
git push origin main
```

Always test the `down()` function locally before pushing a migration to production.

---

## Part 6 — Connection Limits (Supabase)

| Limit | Free | Pro |
|-------|------|-----|
| Database size | 500 MB | 8 GB |
| Supabase Storage | 1 GB | 100 GB |
| Direct connections | 60 | 200 |
| Session pooler connections | 200 | Unlimited |

If Render logs show connection errors under load, switch `DATABASE_URL` on Render
from the direct connection URI to the **Session pooler** URI. No code changes needed —
just update the env var and restart.

---

## Part 7 — CI/CD Summary

The existing `.github/workflows/ci.yml` runs lint, typecheck, tests, and migration
order checks on every pull request. The deploy flow for split hosting is:

```
PR merged to main
  → GitHub Actions CI passes
  → Render auto-deploys backend  (pre-deploy migration runs)
  → Vercel auto-deploys frontend
```

To avoid Render rebuilding on frontend-only changes, configure **path filters** in
Render → **Settings → Build & Deploy → Auto-Deploy**:

```
backend/**
package.json
```

---

## Quick Reference

| Resource | URL |
|----------|-----|
| Frontend | `https://your-app.vercel.app` |
| Backend API | `https://kisumu-iamrs-api.onrender.com` |
| Health check | `https://kisumu-iamrs-api.onrender.com/api/health` |
| Readiness check | `https://kisumu-iamrs-api.onrender.com/api/ready` |
| API docs | `https://kisumu-iamrs-api.onrender.com/api/docs` |
| Supabase dashboard | `https://app.supabase.com/project/<ref>` |
