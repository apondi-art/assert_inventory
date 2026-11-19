# Getting started

Two ways to run the system. Pick one.

| | **A. Demo** | **B. Develop** |
|---|---|---|
| For | Trying it, showing it, reviewing a PR | Writing code with live reload and running tests |
| Needs | Docker | Docker (for the database), Node.js 22+, npm |
| Command | `docker compose up --build` | `npm run setup` once, then `npm run dev` |
| Open | http://localhost:3000 | http://localhost:3000 (web), http://localhost:4000/api/docs (API reference) |

Both load **demo data**: the 18 departments and municipalities, all roles, approval workflows, and one demo account per role.

## A. Demo — one command
```bash
git clone https://github.com/apondi-art/assert_inventory.git
cd assert_inventory
docker compose up --build
```
- Web app: http://localhost:3000 · Mail inbox (every email the system sends): http://localhost:8025
- First build takes a few minutes; later starts take seconds.
- Stop: `Ctrl+C`, or `docker compose down`. Start again from scratch (wipes data): `docker compose down -v`.
- Codespaces: open the repository in a Codespace and it does all of this for you, then forwards the ports.

### Demo logins
All use the password `Demo@Kisumu#2026` (also printed by `bash scripts/demo-credentials.sh`).

| Sign in as | To see |
|---|---|
| `hamu@demo.kisumu.go.ke` | Head of AMU: everything, user and permission administration |
| `amuo@demo.kisumu.go.ke` | AMU Officer: second approver, imports, validation |
| `daso.health@demo.kisumu.go.ke` | Departmental Asset Officer, Health: starts transactions |
| `daco.health@demo.kisumu.go.ke` | Departmental Accounting Officer, Health: approves them |
| `daso.water@…` / `daco.water@…` | Same roles for Water: shows department scoping |
| `val@…` `msk@…` `proc@…` `facc@…` `ia@…` `df@…` `cecm@…` `gov@…` `ict@…` `cust@…` | The other roles |

## B. Develop — one-time setup, then one command
```bash
git clone https://github.com/apondi-art/assert_inventory.git
cd assert_inventory
npm install          # installs the small helper that runs API + web together
npm run setup        # database in Docker, dependencies, schema, demo data (about a minute)
npm run dev          # API :4000 + web :3000, both reload on save
```
Then open http://localhost:3000. Emails sent in development appear at http://localhost:8026.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the API and the web app with live reload |
| `npm test` | Backend test suite (about 100 tests, uses the `iamrs_test` database) |
| `npm run lint` · `npm run typecheck` | Static checks, both apps |
| `npm run check` | Everything CI runs: lint, types, tests, colour-contrast check |
| `npm run db:reset` | Drop everything and re-create the schema with fresh demo data |
| `npm run db:up` · `db:down` · `db:nuke` | Start / stop / wipe the development database |
| `npm run demo` | Same as `docker compose up --build` |

Development defaults live in `backend/.env.dev` (two-step verification is off so demo logins work straight away). The database listens on `localhost:5433`; the demo stack uses `5434` and the mail inbox `8025`, so their databases and inboxes do not clash (the development inbox is `8026`). Both modes serve the web app on port 3000, so run only one of them at a time (`docker compose down` before `npm run dev`).

### Project layout
```
backend/   Express API, workers, migrations, tests      (one folder per module in src/modules)
frontend/  Next.js web app (shadcn on Base UI)           (components/patterns = shared screens)
docker/    container entrypoint, dev database init
deploy/    Fly.io and Render examples
docs/      architecture, module guide, operations, security, ADRs
```
Writing a module (assets, stores, registers …): start from `backend/src/modules/_template/example.ts` and read [DEVELOPING-MODULES.md](DEVELOPING-MODULES.md).

## Troubleshooting
| Symptom | Fix |
|---|---|
| `port is already allocated` (3000, 4000, 5433, 5434, 8025) | Stop whatever uses it, or `docker compose down` / `npm run db:down` |
| `npm run setup` fails on `db:up` | Docker is not running. Start Docker Desktop / the Docker service |
| Sign-in says "Invalid email or password" for a demo user | The database was not seeded with demo data: `npm run db:reset` (or `docker compose down -v && docker compose up --build` for the demo) |
| Tests fail to connect | The development database is not running: `npm run db:up` |
| Page says "This page couldn't load" after pulling new code | Restart `npm run dev`, or rebuild the demo with `docker compose up --build` |
| Windows | Use WSL 2 (Ubuntu) with Docker Desktop's WSL integration; run every command inside WSL |

## Configuration
Everything is an environment variable; `.env.example` lists them all with explanations. The same container image runs in any environment, see [deploy/README.md](../deploy/README.md).
