# Kisumu CGK-IAMRS — Developer A Plan (Platform & Security)

Status: IMPLEMENTED on branch `platform/dev-a` (see README) · 2026-11-19. Deviations: monorepo move dropped (§4b); items deferred are listed in docs/adr/0001-platform-decisions.md
Sources: Developer Guide (Google Doc, Nov 17 2026), `KISUMU COUNTY ASSET REGISTER.xlsx` (42 sheets), repo `apondi-art/assert_inventory` @ `1790168`.
Also: `Kisumu_County_Integrated_Asset_Management_Roles_and_Rights_Chart_Revised.pdf` (roles chart, 4 pp). Guide rule: roles chart wins on rights/approvals; guide wins on technical behaviour. Reconciled in §4a.

---

## 1. Decisions locked

| # | Decision | Choice |
|---|---|---|
| D1 | Codebase strategy | Restructure KatIMS in place. Keep stack, squash migrations, drop unrelated modules, reorganise into guide's modules. |
| D2 | Deployment | Provider-agnostic. One `Dockerfile` → one image (web + API + worker). Config only via env. Runs on Fly, Codespaces, Render, Railway, County VM, k8s. |
| D3 | UI kit | shadcn `base-nova` (Base UI primitives, source in repo), own tokens. Remove Radix + hand-rolled components. TanStack Table for grids. |
| D4 | Team sequencing | Foundation-first. B and C start module work after A0 + A1 skeleton land (~2 weeks). |

## 2. Proposed defaults (review — change any)

| Area | Default | Why |
|---|---|---|
| Repo layout | npm workspaces monorepo: `apps/web`, `apps/api`, `packages/contracts` | Shared zod schemas, permission keys, types across web + API. No extra tooling. |
| Backend | Keep Express 5 + Knex + TypeScript. Add zod validation, `zod-to-openapi` → OpenAPI 3, RFC 7807 errors, helmet, rate limit, pino logs | Least churn; meets guide §16 (OpenAPI, problem JSON). |
| DB | Postgres 16 + PostGIS + pg_trgm. One schema per module. RLS on dept-scoped tables | Guide §4, §7, §12.2, §16. |
| Jobs | pg-boss (Postgres-backed queue) | No Redis; one less service to deploy. |
| Files | S3-compatible driver (MinIO in compose; Tigris/R2/S3/County MinIO in prod) + local-disk driver fallback | Provider-agnostic; KatIMS writes to container disk today (lost on redeploy). |
| Auth | Server sessions in Postgres, HttpOnly + Secure + SameSite=Strict cookie, argon2id, TOTP MFA (flag `MFA_REQUIRED`, off in demo seed) | Guide §14. Same-origin (single image) makes cookies trivial. Replaces JWT-in-localStorage. |
| Frontend data | TanStack Query + TanStack Table, react-hook-form + zod (schemas from `contracts`) | Fast, cached, typed end-to-end. |
| Tests | Vitest + Supertest against real Postgres (compose service in CI), Playwright smoke e2e | Guide §19; KatIMS has zero tests. |
| CI | GitHub Actions: lint → typecheck → test → build image → push GHCR | Guide §14 change management. |

---

## 3. Work split recap (guide §20)

| | Dev A — Platform & security | Dev B — Assets & valuation | Dev C — Inventory & registers |
|---|---|---|---|
| Owns | core, iam, workflow, audit, notifications, reporting (query engine, report builder, dashboards), imports/exports framework, CI/CD, hosting, backups | assets, tagging, valuation, land/buildings/infra/GIS, verification PWA, asset reconciliation | inventory, projects (WIP, maintenance, sponsors), finance_registers, legal_registers, Treasury templates, migration scripts |
| First | Repo, environments, auth + MFA, org tree, code tables, permission matrix, workflow engine, audit, list-page framework | Asset core + class extensions, REG/MOV/TRF/ASG, asset code + QR | Item master, stores, GRN/REQ/ISS/TRO/TRI with MAC, stock ledger |
| Later | Report builder, scheduled reports, dashboards, hardening, pen-test fixes, perf | Depreciation engine, RVL/IMP/DSP/LOS, offline verification, maps, reconciliation | Stock-take, alerts, inventory reports, all financial/legal registers, Treasury pack, opening balances |
| Reviews | B and C (security, permissions) | C (calculations) | A (exports, templates) |

## 4. Dev A gap analysis — what KatIMS already has

| Dev A deliverable | In repo today | Verdict |
|---|---|---|
| Repo + environments | Two Dockerfiles, two `fly.toml` (`katims-backend`, `katims-frontend`). README references `docker-compose.yml` + `nginx/` that don't exist. No devcontainer. | **Rebuild** — single image, compose, devcontainer |
| CI/CD | None | **Build** |
| Tests | None (`"test": "echo Error"`) | **Build** harness |
| Auth | JWT (7d) in `localStorage`, bcrypt, invites, password reset, email via Brevo/Resend/nodemailer | **Rework** → cookie sessions, argon2id, MFA, lockout. Reuse invite/reset flows + mailer |
| Users / roles / permissions | 3 hard-coded roles (`admin`, `dept_head`, `officer`) + JSON `staff.roles`; `authorize(...roles)` | **Replace** with permission catalogue + role matrix + scopes (14 roles) |
| Org tree | Flat `departments` table (no codes, no hierarchy) | **Build** County → Dept/Muni → Directorate → Sub-county/Ward → Station → Building → Room/Store |
| Code tables, number series, FY/periods | Hard-coded Postgres enums; `asset_number_seq` | **Build** |
| Workflow engine | Per-module hard-coded state machines (requisitions, assets, projects) | **Build** generic engine |
| Audit | Per-module `*_activity` tables, mutable | **Build** append-only, hash-chained `audit_event` |
| Notifications | `notifications` table, bell UI, daily `setInterval` checks | **Keep + extend** (templates, recipient rules, reminders/escalation) |
| Query engine / list framework | Each page fetches + filters ad hoc | **Build** |
| Exports | `excelExport.ts`, `pdfExport.ts` (server, exceljs/pdfkit) + jspdf/xlsx client-side | **Reuse server utils** inside export framework; drop client-side export libs |
| Imports | None | **Build** |
| Jobs | `setInterval` in API process | **Replace** with pg-boss worker |
| Files | multer → container disk, `uploads/` | **Replace** with storage driver |
| Security hardening | `cors()` wide open, no helmet, no rate limit | **Build** |
| Design system | Mixed: hand-rolled Button/Card/Input/Table + Radix dialog/dropdown + 3 Base UI (badge, tabs, sheet) | **Rebuild** on shadcn base-nova |

Bottom line: Dev A's slice is ~90% unstarted. Reusable: mailer, invite/reset flows, export utils, notification table/bell, Kisumu locations list, some asset UI (handed to B).

## 4a. Roles chart vs Developer Guide — reconciliation

The chart is narrower: 3 operational roles (DASO → DACO → HAMU), 3 oversight viewers (Director Finance, CECM Finance, Governor), plus statutory actors (Procurement / Disposal Committee, Accounting Officer). The guide adds 9 roles from the SOW (AMUO, VAL, MSK, DSK, CUST, PROC, FACC, IA, ICT). Additions don't conflict with the chart; they cover modules the chart doesn't address (stores, valuation, financial registers). Workflows (registration, transfer, disposal stages) match.

Real differences — chart wins, matrix seeded accordingly:

| # | Topic | Guide | Roles chart | Seed |
|---|---|---|---|---|
| 1 | CECM + Governor | One role `EXV` | Two separate offices with slightly different views | Two roles `CECM`, `GOV` (same permissions at seed; County can diverge) → 15 roles |
| 2 | Audit trail for CECM / Governor | No access | "View as oversight" | Read audit trail (county) |
| 3 | View county-wide asset list for CECM / Governor | Summary only | "Yes" | Full read-only asset list + dashboards. Flag to County: chart §3 text describes dashboards/summaries only |
| 4 | Director Finance on reports | Export | "View" | View only; export behind a separate key (`reports.*.export`) County can grant |
| 5 | User / settings management | HAMU + ICT (accounts only) | HAMU only | HAMU only. ICT keeps technical rights (MFA reset, sessions, health, backups) but no account creation unless County grants |
| 6 | Validation step in registration / transfer | "AMUO / HAMU validate and post" | Head of AMU validates | Step approver rule = AMU unit (AMUO or HAMU). If no AMUO user exists, resolves to HAMU. Chart §6 ("HAMU should not be sole initiator, validator and authoriser") still enforced by SoD |
| 7 | HAMU initiating transfers / disposals | Not in guide matrix | "Yes / oversight" | HAMU gets `create` on TRF and DSP; SoD blocks HAMU from also validating own initiation |
| 8 | Statutory disposal approval | PROC role approves | Procurement / Disposal Committee + authorised Accounting Officer; DACO "only where formally authorised"; HAMU "no, unless delegated by law" | Separate keys `assets.disposal.statutory_approve` and `assets.disposal.accounting_officer_approve`, assigned to named users; non-grantable by HAMU to self |

Other chart points that shape Dev A work:
- Chart §8: periodic access reviews, mandatory document uploads, configurable validation rules, backups/recovery tests, encryption → already in A1, A3, A7.
- Chart §8: "standalone initial deployment with export/API for future IFMIS" → matches guide §13.4.
- Chart §9: County ICT Directorate provides development, hosting, cybersecurity; Internal Audit provides assurance → prod hosting likely County DC (see R2), IA read role justified.
- Chart footer: "proposed administrative design", must be aligned with law before deployment → matrix stays data, editable by HAMU with maker-checker.

## 4b. PR #1 (merged 2026-11-19) — impact and plan revisions

PR #1 "Feature/ci setup" (by the repo owner, base `develop`) was approved and merged by Dev A (Hilary) with a note that follow-up PRs fix its issues and complete the Dev A section. It names "Wycliffe and Hillary" as module developers who build on its stubs.

What it delivered: CI (lint + build, backend and frontend), dev/staging compose (postgres, backend, frontend, worker, mailpit), `conventions.ts`, `permissions.ts` (14 roles, code-based checks), `workflow.ts` (stubs, 40+ document types), `_skeleton.ts`.

Revisions to this plan:

| # | Was | Now |
|---|---|---|
| 1 | Monorepo move to `apps/api`, `apps/web`, `packages/contracts` | **Dropped.** Keep `backend/` and `frontend/`; avoids breaking merged CI/compose paths and B/C branches. Shared contracts live in `backend/src/contracts` and are consumed by the frontend through a generated types file |
| 2 | Compose written from scratch | Keep PR #1 `docker-compose.yml` as the multi-container dev stack; add a root single-image `Dockerfile` and `compose.single.yaml` for portable deploy and Codespaces |
| 3 | Branch from `main` | Branch from `develop`; PRs target `develop` |
| 4 | CI new | Extend `ci.yml`: Vitest + Postgres service, contrast check, image build/push, Node 22 |
| 5 | A1 builds permissions | Replace `permissions.ts` functions with `can()` over the DB-backed matrix; keep exported function names as thin wrappers so B/C code written against them still compiles. Add CECM and GOV (15 roles) |
| 6 | RFC 7807 from day one | Fix `sendError()` to emit problem JSON (keep `code`); add `assertRowVersion` that throws a typed error |
| 7 | numeric(18,2) money | **Fix `conventions.ts`**: integer-KES rule replaced by string/decimal money (`numeric(18,2)`, ROUND_HALF_UP). Do before B/C write money columns |
| 8 | Workflow engine new | Keep stub signatures (promised stable); implement behind them; add `registerDocumentType()` for the `post()` hook |

Order change: money + error-format + permission-matrix fixes go first (A0b, days 1–3), because B and C are already coding against `conventions.ts` and `permissions.ts`.

---

## 5. Target architecture

### 5.1 Repo layout

```
.
├── apps/
│   ├── api/                      # Express 5 + Knex
│   │   ├── src/
│   │   │   ├── platform/         # Dev A: http, db, auth middleware, errors, storage, jobs, openapi
│   │   │   ├── modules/
│   │   │   │   ├── core/         # A: org tree, code tables, number series, periods
│   │   │   │   ├── iam/          # A: users, roles, permissions, sessions, MFA, delegation
│   │   │   │   ├── workflow/     # A: routes, steps, instances, actions
│   │   │   │   ├── audit/        # A
│   │   │   │   ├── notifications/# A
│   │   │   │   ├── reporting/    # A: query engine, datasets, exports
│   │   │   │   ├── imports/      # A: wizard framework
│   │   │   │   ├── assets/       # B
│   │   │   │   ├── valuation/    # B
│   │   │   │   ├── tagging/      # B
│   │   │   │   ├── inventory/    # C
│   │   │   │   ├── projects/     # C
│   │   │   │   └── registers/    # C (finance_registers, legal_registers)
│   │   │   ├── server.ts         # HTTP entry
│   │   │   └── worker.ts         # pg-boss worker entry
│   │   ├── migrations/           # 000_baseline + per-module, timestamped
│   │   └── seeds/                # reference data + demo data
│   └── web/                      # Next.js 16 app router
│       ├── app/(auth)/ …  app/(app)/ …
│       ├── components/ui/        # shadcn base-nova, owned
│       ├── components/patterns/  # DataTable, FilterBar, ApprovalTimeline, FormShell, PageHeader …
│       └── lib/
├── packages/contracts/           # zod schemas, permission keys, dataset defs, shared types
├── docker/                       # entrypoint, supervisor script
├── Dockerfile                    # single multi-stage image
├── compose.yaml                  # app + postgres(postgis) + minio + mailpit
├── .devcontainer/                # Codespaces
├── fly.toml.example              # one example per provider, not required to run
└── docs/adr/                     # architecture decision records
```

Modules talk only through exported service functions (guide §2). Lint rule (`eslint-plugin-boundaries` or `no-restricted-imports`) blocks cross-module table access.

### 5.2 Runtime (one image)

```
                 ┌──────────────── container ($PORT) ─────────────────┐
browser ──https──▶ Next.js standalone :$PORT                          │
                 │   /api/*  ──rewrite──▶ API (Express) 127.0.0.1:4000 │
                 │                         worker (pg-boss)            │
                 └─────────────┬──────────────────┬───────────────────┘
                               │                  │
                         Postgres 16          S3-compatible
                     (PostGIS, pg_trgm)      (MinIO / Tigris / S3)
```

- `docker/start.mjs` supervisor spawns web + api (+ worker when `RUN_WORKER=true`), forwards signals, exits if any child dies so the platform restarts it.
- `ROLE=web|api|worker|all` env lets the same image split into separate processes later (Fly process groups, k8s deployments) with zero code change.
- Migrations: `MIGRATE_ON_START=true` (default for demos) or run `node apps/api/dist/migrate.js` as a release command.
- Health: `GET /api/health` (liveness), `GET /api/ready` (DB + storage).

### 5.3 Env contract (only config surface)

`DATABASE_URL`, `SESSION_SECRET`, `APP_URL`, `STORAGE_DRIVER=s3|local`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `SMTP_URL`, `MAIL_FROM`, `MFA_REQUIRED`, `SEED=none|reference|demo`, `RUN_WORKER`, `MIGRATE_ON_START`, `LOG_LEVEL`, `QR_HMAC_SECRET`.

### 5.4 Run targets

| Target | How |
|---|---|
| Local | `docker compose up` → http://localhost:3000, mail at http://localhost:8025 |
| Codespaces | Open repo → devcontainer runs compose with `SEED=demo` → port 3000 auto-forwarded. Demo login per role printed on start. |
| Fly | `fly launch --dockerfile Dockerfile` + Fly Postgres + Tigris; `fly.toml.example` provided |
| Any VM / County DC | `docker run --env-file .env ghcr.io/<org>/iamrs:<tag>` + Postgres + MinIO |

Data residency: guide §21 #1 default is County data centre, and DPA 2019 wants data in Kenya. Fly has no Kenya region → treat Fly/Codespaces as demo/staging only until hosting is decided. Portable image keeps that decision cheap.

---

## 6. Phased plan

Estimates assume one developer (you) full-time. A0 + A1-core unblock B and C.

### A0 — Foundation & restructure (week 1–2) · unblocks everyone

1. Tag current state `katims-legacy` for reference.
2. Convert to npm-workspaces monorepo (`apps/api`, `apps/web`, `packages/contracts`).
3. Delete unrelated modules: complaints, requisitions (procurement), payments, milestones, project notes/reports/archives, KatIMS analytics. Keep projects code only in the tag (Dev C rebuilds WIP to guide §11.2).
4. Squash 56 migrations → `000_baseline` with only what survives; new migrations per module, timestamped names (KatIMS has duplicate `026_`, `028_`, `041_`, `051_` prefixes).
5. Remove junk: `dev.db`, `clean_db.cjs`, `clear-all-data.*`, `schema.sql`, `run_test_setup.sh`, `setup_db.sh`, Supabase RLS script, stale docs (`agentic.md`, `AGENTS.md` rewritten for this project).
6. Single `Dockerfile` (multi-stage, node 22-alpine, non-root, tini), `docker/start.mjs` supervisor, `compose.yaml` (postgis, minio, mailpit), `.devcontainer/`, `.env.example`.
7. Platform layer: config loader (zod-validated env), Knex with per-request transaction, pino logging + request IDs, RFC 7807 error handler, helmet, CORS locked to `APP_URL`, rate limiter, idempotency-key middleware, optimistic-lock helper (`row_version` → 409), OpenAPI generation at `/api/docs`.
8. Storage driver (S3 + local), magic-byte check, size limits, SHA-256 on upload.
9. pg-boss worker entry; port existing daily checks.
10. Test harness: Vitest + Supertest, DB reset per suite, factories. Playwright smoke (login → dashboard).
11. CI workflow; image to GHCR on `main`.
12. Design-system skeleton (see §7): tokens, fonts, app shell (sidebar, top bar, global search slot, command palette), auth pages restyled.
13. `docs/adr/0001…` for D1–D4 + defaults in §2. `CONTRIBUTING.md` with module template, PR rules.

Done when: `docker compose up` gives a running, styled login on a clean machine; Codespaces opens to a working demo; CI green; image runs on Fly with only env vars.

### A1 — IAM: users, roles, permissions, scope (week 2–4)

1. Schema `iam`: `user`, `session`, `mfa_factor`, `role` (15: guide §4 with EXV split into CECM + GOV, per §4a), `permission` (catalogue seeded from code), `role_permission` (matrix as data), `user_role` (role + scope: county / department[] / store[] / own), `delegation`, `matrix_change_request`.
2. Auth: argon2id, breached-password check (k-anonymity HIBP or bundled list — offline option for County DC), 12-char min, last-5 reuse block, lockout 5/15 min, generic errors, new-device email.
3. Sessions: Postgres-backed, 15 min idle / 8 h absolute, one active session default, revoke on password/role change, admin revoke.
4. MFA: TOTP enrol + verify, recovery codes, re-prompt (`step-up`) helper used by approvals, PII exports, matrix changes, period close.
5. `can(user, 'module.object.action', record?)` + `requirePermission()` middleware: permission key + scope + record state (guide §4 three checks).
6. Scope in data layer: `scoped(qb, user, dataset)` helper + Postgres RLS (`SET LOCAL app.user_id`, `app.dept_ids`) on dept-scoped tables.
7. SoD primitives exposed to workflow: `assertNotInitiator`, `assertNotPriorActor`, `assertNotCustodian`.
8. Field masking rules (PII visible only to FACC/IA/HAMU; unmasked views audited).
9. Admin UI: users list, invite (reuse KatIMS flow), role assignment with scope pickers, permission matrix grid (edit → change request → second HAMU/AMUO approves), delegation, sessions.
10. ICT role: can create accounts + reset MFA, cannot assign business roles.
11. Generated permission tests: every endpoint × every role, in/out of scope.

Ship early (end week 2): `can()`, `requirePermission()`, `scoped()`, seed roles — B and C need these on day 1.

### A2 — Core master data (week 3–4, parallel with A1)

1. Org tree tables with parent, code, name, active, effective dates; 18 departments/municipalities seeded (codes from guide §3, flagged "to confirm").
2. Code tables: asset classes (15) + categories, sources of funds, modes of acquisition, conditions, reason codes, suppliers, UoM, currencies + daily rates, banks, public holidays, approval thresholds.
3. Financial years (Jul–Jun) + 12 periods + adjustment period; Open / Soft-closed / Closed; `assertPeriodOpen(date)` for posting.
4. Number series: locked table, `nextNumber('GRN', dept, fy)` inside posting transaction (gap-free), format templates (`GRN/FIN/2026-27/000123`, `KSM-[CLASS]-[DEPT]-[YEAR]-[SEQ]`).
5. Generic code-table admin UI (one screen driven by table definitions).

### A3 — Workflow engine (week 4–6)

1. Tables per guide §6: `workflow_route`, `workflow_step`, `workflow_instance`, `workflow_action`.
2. Registration API for B/C: `registerDocumentType({ type, permissionPrefix, post: (trx, doc) => …, validate, printLayout })`.
3. Route selection (most specific conditions win), version frozen on instance.
4. Approver resolution at step open (role + scope rule), excludes initiator and prior actors; no eligible approver → HAMU exception queue.
5. Actions: submit, approve, reject, return, request info (pause SLA), recall, reverse hook. Parallel groups. Threshold-added steps.
6. E-signature: step-up MFA/PIN, SHA-256 of document snapshot + user/time/IP.
7. Posting: final step runs registered `post()` in one DB transaction with row locks; failure returns to last approver with error.
8. SLA in working hours (holiday table), reminders at 50/100 %, escalation 200 % (pg-boss jobs).
9. UI: approvals inbox (by age, filters), document timeline component, route configuration screen for HAMU.
10. Tests: SoD cases, route versioning, parallel steps, posting rollback.

### A4 — Audit + notifications (week 5–7)

1. `audit.audit_event` partitioned monthly, hash-chained, insert-only grant + trigger. Middleware/helper records create/update/approve/export/login/view-sensitive with JSON diff.
2. History tab component (audit + ledger entries) any module can drop in.
3. Notifications: templates, recipient rules (role + scope), in-app + email, user opt-out for non-mandatory, digest jobs. Port KatIMS bell UI to new design system.
4. Security alerts (failed logins, mass export, privilege change) → HAMU/ICT/IA.

### A5 — Query engine, list framework, exports (week 6–9)

1. Dataset registry in `contracts`: base view, columns (type, label, permission, mask), default columns, date fields, scope rule.
2. `POST /api/v1/query`: allow-listed filters/ops per type, search, sort, group, aggregates, `as_at` hook (ledger-backed datasets supply the rebuild), server pagination with totals. Parameterised SQL only.
3. Global search (`pg_trgm`) across registered searchable fields, grouped by type, scope-filtered; QR string jumps to asset.
4. Saved views (personal / department / county).
5. `<DataList dataset="…">` = FilterBar + saved views + DataTable + export menu + bulk actions. B and C get every list screen for free.
6. Exports from the same query: CSV (BOM, injection guard), XLSX (frozen header, totals, filter sheet), PDF (crest, filters, page x/y, signature blocks, watermark). >5,000 rows → background job + expiring link. Export log.
7. Treasury template engine hook: master `.xlsx` templates stored in system; Dev C fills mappings per register.

### A6 — Import framework (week 8–10)

1. Upload (xlsx/xls/csv/zip), streaming read, messy-sheet reader (skip title rows, find header row, join 2-row/merged headers, ignore `Column1`, stop at "Prepared by", drop empty rows/cols — handles the 16,355-col Office equipment sheet).
2. Sheet → register matching by name + headers; column auto-map + saved mappings.
3. Dry run with per-row/column errors, downloadable highlighted xlsx.
4. Commit all-or-nothing (or per sheet by AMUO), records enter as Draft/OPN through workflow; batch rollback before approval; provenance (batch, file, sheet, row).
5. Registration API for B/C: `registerImporter({ register, columns, validateRow, toDraft, dependsOn })`.
6. Round-trip edit mode (hidden id + row_version → AMD drafts).

### A7 — Ops & hardening (week 10–12, then ongoing)

Backups doc + scripts (pg_dump nightly, WAL/PITR where provider supports), restore runbook, nightly projection-integrity job hook, CSP, dependency scan + SBOM in CI, image scan, ZAP baseline in CI, security policy page, admin manual.

### Later (Release 2)

Report builder + scheduled reports, role dashboards (tiles drill to rows), SSO/OIDC readiness, performance/load tests at §17 volumes, pen-test fixes.

### Timeline at a glance

```
week   1  2  3  4  5  6  7  8  9 10 11 12
A0     ██████
A1        ███████
A2           █████
A3                ███████
A4                   ██████
A5                      ██████████
A6                            ████████
A7                                  ██████→
B/C start ▲ (end wk 2, on A0 + A1-core)
```

Fits guide's Release 1 (~13 weeks) for platform scope.

---

## 7. Design system (shadcn base-nova on Base UI)

- Regenerate `components/ui/*` via `shadcn add` (base-nova): button, input, textarea, select, combobox, checkbox, radio, switch, dialog, sheet, popover, dropdown-menu, tabs, tooltip, toast (sonner), badge, card, skeleton, separator, avatar, command, calendar/date-range, breadcrumb.
- Delete hand-rolled `Button/Card/Input/Label/Table/Dialog/DropdownMenu` and remove `@radix-ui/*`, `jspdf`, `jspdf-autotable`, `xlsx`, `axios` (use `fetch` wrapper).
- Tokens in `globals.css` (`@theme`): County palette below, status colours, radius, shadows; light + dark.

### 7.1 County palette (from kisumu.go.ke + crest), WCAG 2.1 AA verified

Source colours (2026-11-19): site theme cyan `#23C7E0`, site gold `#F2BA21`, crest gold ring `#F8C858`, crest lake blue `#0888C8`, crest green hills. Raw site colours **fail** AA as text/buttons (cyan on white 2.04:1, gold on white 1.78:1; KatIMS's current `#06B6D4` button 2.43:1). So brand hues kept, lightness tuned.

| Token | Hex | Use | Contrast (pair) |
|---|---|---|---|
| `lake-950` | `#062B40` | Sidebar / header bg | white text 14.71 · gold text 8.28 |
| `lake-900` | `#0A3D5A` | Sidebar hover | white 11.49 |
| `lake-700` | `#08557F` | Primary hover, links on light bg | white 8.03 · on slate-50 7.67 |
| `lake-600` | `#0B6A9E` | **Primary** buttons, links, active states | white 5.88 · on lake-50 5.46 |
| `lake-500` | `#0E86C4` | Focus ring, chart series 1 | vs white 4.02 (≥3 non-text) |
| `lake-400` | `#38B2EA` | Dark-mode primary (ink text) | `#062B40` text 6.11 |
| `lake-300` | `#7CC9F0` | Dark-mode links | on slate-950 10.23 |
| `lake-200` | `#A9DAF3` | Sidebar muted text | on lake-950 9.82 |
| `lake-50` | `#EEF8FD` | Info / selected row bg | lake-800 text 7.45 |
| `gold-400` | `#F2BA21` | **Accent** fills (badges, highlights, active nav marker) — never as text on light | ink `#1F1500` text 10.14 |
| `gold-300` | `#F7CF5F` | Dark-mode accent text | on slate-950 12.52 |
| `gold-700` | `#9A6E00` | Chart series gold | vs white 4.56 |
| `gold-800` | `#7A5200` | Gold text on white | 6.92 |
| `gold-50` | `#FDF6E0` | Pending/warning badge bg | gold-900 `#6B4700` text 7.69 |
| `slate-900` | `#0F172A` | Body text | on slate-50 17.06 |
| `slate-600` | `#475569` | Muted text | on white 7.58 |
| `slate-500*` | `#7D8799` | Input / control borders | vs white 3.62 (≥3 non-text) |
| `slate-200` | `#E2E8F0` | Decorative dividers / card borders only | n/a (not a control boundary) |
| `slate-50` | `#F8FAFC` | Page bg | — |
| success | `#15803D` btn / `#166534` on `#F0FDF4` | Approved, posted | 5.02 / 6.81 |
| warning | `#78350F` on `#FFFBEB` | SLA due, returned | 8.75 |
| danger | `#B91C1C` btn / `#991B1B` on `#FEF2F2` | Rejected, destructive | 6.47 / 7.60 |
| Dark bg / card | `#0B1220` / `#111A2E` | Dark mode surfaces | slate-100 text 17.09 · slate-400 muted 6.76 · border `#64748B` 3.64 |

Rules:
- Text ≥ 4.5:1, large text / icons / control borders / focus rings ≥ 3:1 (WCAG 1.4.3, 1.4.11). Contrast check script added to CI against the token file.
- Gold is a fill colour, not a text colour on light surfaces.
- Status never by colour alone: every badge has text + icon (WCAG 1.4.1).
- Focus: 2 px `lake-500` ring + 2 px offset, visible in both themes.
- Look: deep lake-blue sidebar with gold active marker, white content cards on slate-50, lake-600 primary actions. Crest in sidebar header and on PDF exports.
- Typography: Inter or Geist via `next/font`, tabular numerals for money columns.
- Patterns (`components/patterns`): `AppShell`, `PageHeader`, `DataTable` (TanStack, virtualised rows, sticky header, column picker), `FilterBar`, `MoneyCell`, `StatusBadge`, `ApprovalTimeline`, `DocumentViewer`, `FormShell` (sectioned, sticky action bar), `EmptyState`, `CommandPalette` (⌘K, global search).
- Perf: server components for shells, client islands for tables/forms, route-level code splitting, no client-side export libs, skeletons not spinners, optimistic UI on approvals.
- Accessibility: WCAG 2.1 AA, keyboard nav (Base UI handles focus/ARIA), 360 px layouts.

---

## 8. Contracts B and C get from A (end of week 2 → week 6)

| Need | API | Ready by |
|---|---|---|
| Module template + boundaries | `apps/api/src/modules/_template` | wk 1 |
| Auth context in handlers | `req.ctx.user`, `req.ctx.trx` | wk 1 |
| Permission check | `requirePermission('assets.asset.create')`, `can()` | wk 2 |
| Scoped queries | `scoped(qb, ctx, 'assets')` + RLS | wk 2–3 |
| Code tables / org lookups | `core.getDepartment()`, `core.listCodes('condition')` | wk 3 |
| Number series | `core.nextNumber(trx, 'ASSET', {class, dept, year})` | wk 4 |
| Period guard | `core.assertPeriodOpen(trx, date)` | wk 4 |
| Workflow | `workflow.registerDocumentType({...})`, `workflow.submit()` | wk 6 |
| Audit | `audit.record(trx, event)` | wk 5 |
| Notifications | `notify(trx, 'approval_waiting', {...})` | wk 6 |
| List screens | `registerDataset()` + `<DataList dataset>` | wk 8 |
| Imports | `registerImporter()` | wk 10 |

Interim rule for B/C before A3 lands: write transactions as Draft/Submitted with a stub `post()`; wire to engine when it ships. No module-specific approval tables.

---

## 9. Risks & open items

| # | Item | Impact | Proposed handling |
|---|---|---|---|
| R1 | Roles chart vs guide differences (§4a #3, #4, #5) | Seed matrix may need changes after County review | Matrix is data; seed per chart; list the 3 flagged rows for AMU confirmation |
| R2 | Hosting undecided; DPA wants Kenya hosting; chart §9 names County ICT Directorate as host | Fly unsuitable for prod data | Portable image; Fly/Codespaces = demo only; expect County DC prod |
| R3 | Guide's full scope ≈ 24 weeks for 3 devs | 13-week go-live at risk | Two releases (guide default) |
| R4 | MFA friction in demos | Demo UX | `MFA_REQUIRED=false` for demo seed, on for staging/prod |
| R5 | Workflow engine is the critical path for B/C | Blocks posting | Stub `post()` pattern (§8); engine by wk 6 |
| R6 | Breached-password check needs internet | County DC may be offline | Bundled top-N list + optional HIBP |
| R7 | KatIMS asset/projects UI reuse | B/C may want it | Kept in `katims-legacy` tag; cherry-pick as needed |
| R8 | Dept/municipality codes and names unconfirmed | Seeds change | Seed as data, editable via code-table UI |

## 10. Next steps after approval

1. Fork/branch strategy agreed with B/C (trunk + short-lived PR branches, `main` protected).
2. Start A0 on branch `platform/foundation`; first PR = monorepo move + Docker/compose/devcontainer only (mechanical, easy review).
3. Second PR = baseline migration + module removal.
4. Third PR = platform layer + design-system shell.
