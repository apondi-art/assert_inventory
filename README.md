# Kisumu County Integrated Asset Register & Management System (CGK-IAMRS)

One modular monolith: a REST API (Express + PostgreSQL), a web app (Next.js + shadcn on Base UI) and a background
worker, shipped as **one container image** that runs anywhere from environment variables.

**Try it** (needs only Docker):
```bash
git clone https://github.com/apondi-art/assert_inventory.git && cd assert_inventory
docker compose up --build        # → http://localhost:3000   (mail inbox: http://localhost:8025)
bash scripts/demo-credentials.sh # demo logins, one per role (password Demo@Kisumu#2026)
```
**Develop** (Node 22+ and Docker):
```bash
npm install && npm run setup     # once: database, dependencies, schema, demo data (~1 minute)
npm run dev                      # API :4000 + web :3000 with live reload
npm test                         # ~100 backend tests
```
GitHub Codespaces: open the repo — the dev container runs the demo for you. Full guide, demo logins and troubleshooting: **[docs/GETTING-STARTED.md](docs/GETTING-STARTED.md)**.

## What is in the box (Developer A: platform & security)
| Area | Where | What it gives modules B and C |
|---|---|---|
| Users, roles, permissions | `backend/src/modules/iam` | 15 roles, permission catalogue, DB-stored role matrix with maker-checker changes, scope (department / store / own), delegation, TOTP MFA, step-up, sessions, lockout, access reviews |
| Master data | `modules/core` | Org tree, code tables, financial years/periods (open / soft-closed / closed), gap-free number series, SLA calendar |
| Approval workflow | `modules/workflow` | One engine: routes as data (versioned), SoD, parallel steps, SLAs + escalation, e-signature, posting with rollback to last approver |
| Audit & notifications | `modules/audit`, `modules/notifications` | Hash-chained append-only audit, in-app + email notifications with templates |
| Query engine & exports | `modules/reporting` | Register a *dataset* → filters, search, as-at, grouping, saved views, CSV/Excel/PDF, background exports, Treasury template fill, global search, dashboards |
| Bulk import | `modules/imports` | Messy-workbook reader, mapping, dry-run, error reports, all-or-nothing batches, rollback |
| Files | `modules/files` | Encrypted storage (S3 or disk), magic-byte checks, versioned attachments |
| UI | `frontend` | App shell, DataList, approval timeline, step-up dialog, admin screens, County palette (WCAG AA, checked in CI) |

Developers B and C: read **docs/DEVELOPING-MODULES.md** and copy `backend/src/modules/_template/example.ts`.

Docs: [Getting started](docs/GETTING-STARTED.md) · `docs/ARCHITECTURE.md` · `docs/DEVELOPING-MODULES.md` · `docs/OPERATIONS.md` · `docs/SECURITY.md` · `docs/DEMO.md` · `docs/adr/` · `deploy/README.md` · API reference at `/api/docs`.
