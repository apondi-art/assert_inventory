# Deploying the Kisumu IAMRS

One container image runs everything (web, API, background worker). It is configured **only** with environment
variables (see `../.env.example`), so the hosting decision (County data centre, Fly, Render, Railway, Kubernetes)
can be made later without code changes.

| Target | How |
|---|---|
| Laptop / Codespaces demo | `docker compose up --build` (demo accounts, mail inbox on :8025). In Codespaces the dev container does this for you. |
| Any VM or County data centre | `docker compose -f docker-compose.staging.yml --env-file .env up -d` using the published image, behind the County's TLS reverse proxy |
| Fly.io | `deploy/fly.toml.example` (demo / staging; no Kenyan region) |
| Render | `deploy/render.yaml` |
| Railway / others | New service from the `Dockerfile`, add a Postgres with PostGIS, set the variables from `.env.example` |
| Kubernetes | Same image; run `ROLE=web`/`ROLE=api`/`ROLE=worker` as separate Deployments if you want to scale them apart |

## Requirements
- PostgreSQL 15+ with `pgcrypto`, `citext`, `pg_trgm` (and `postgis` for Developer B's land/GPS features).
- A TLS-terminating proxy in front (cookies are `Secure` in production).
- Optional: S3-compatible object storage (`STORAGE_DRIVER=s3`), SMTP, ClamAV (`CLAMAV_HOST`).

## First start
`MIGRATE_ON_START=true` applies migrations; `SEED=reference` loads roles, the permission catalogue, the 13 departments +
5 municipalities, code tables, the current financial year and default approval routes; `ADMIN_EMAIL` / `ADMIN_PASSWORD`
create the first Head of AMU (forced to change the password and enrol MFA at first sign-in). **Never use `SEED=demo` in production.**

## Backups (guide §14)
Nightly `pg_dump` plus WAL archiving for point-in-time recovery (RPO 15 min, RTO 4 h), encrypted, with an off-site copy in a
second Kenyan location. Uploaded files live in `/data/uploads` (or the S3 bucket) and are **already encrypted by the
application**; back them up with the database. Test a restore each quarter. See `docs/OPERATIONS.md`.
