# Operations

For the initial hosting setup (Vercel + Supabase + Render) and the ongoing migration
workflow see **[DEPLOYMENT.md](./DEPLOYMENT.md)**.

- **Health**: `GET /api/health` (liveness), `GET /api/ready` (database + storage).
- **Logs**: JSON (pino) to stdout with `request_id`; secrets and cookies redacted.
- **Jobs** (pg-boss): SLA reminders/escalation (5 min), audit partitions (daily), audit chain verification (daily, alerts HAMU/ICT/IA), attachment expiry alerts, export expiry, session/idempotency purge, email outbox (10 s).
- **Backups**: nightly `pg_dump` + WAL archiving, encrypted, second Kenyan site; quarterly restore test with a signed report. Files are encrypted by the app; back up `/data/uploads` or the bucket with the database.
- **Restore check**: after restore run `GET /api/v1/audit/verify` (admin) — the hash chains must report intact.
- **Rotating secrets**: `SESSION_SECRET` (signs CAPTCHA; sessions are server-side) can rotate freely. `FIELD_ENCRYPTION_KEY` re-encrypts MFA secrets and files: do not change it without a migration.
- **Upgrades**: deploy the new image; `MIGRATE_ON_START=true` migrates. For zero-downtime run `node backend/dist/cli/migrate.js` as the release command.
- **Break-glass**: create a sealed HAMU account (`is_break_glass`), store credentials offline; any use is audited. (Alerting on use is part of A7 hardening.)
