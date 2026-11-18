# KatIMS Docker Setup and Deployment Guide

This document provides comprehensive instructions for running KatIMS locally with Docker and deploying it.

---

## Running KatIMS with Docker Locally

This project is fully containerized using Docker and Docker Compose. You can run the entire stack (Database, Backend, and Frontend) with a single command.

### Prerequisites

- Docker installed on your machine
- Docker Compose installed

### Getting Started

1.  **Navigate to the project root directory**.
2.  **Start all services in the background**:

    ```bash
    docker-compose up -d --build
    ```

    **Stopping and starting**:

    ```bash
    docker-compose down && docker-compose up --build
    ```

    The `-d` flag runs containers in detached mode (background), and `--build` rebuilds images with your latest code.

3.  **Follow the logs** (optional):

    ```bash
    docker-compose logs -f
    ```

### Accessing the Application

With nginx (recommended):

-   **Frontend**: Open [http://localhost](http://localhost)
-   **Backend API**: [http://localhost/api](http://localhost/api)

Without nginx (direct access):

-   **Frontend**: [http://localhost:3000](http://localhost:3000)
-   **Backend API**: [http://localhost:5000](http://localhost:5000)
-   **Database**: Connect to `localhost:5433` (Username: `user`, Password: `password`, Database: `katims`)

### Useful Docker Commands

| Command | Description |
|---------|-------------|
| `docker-compose up -d --build` | Start all services in background and rebuild images |
| `docker-compose ps` | List all running containers |
| `docker-compose logs -f` | Tail logs for all services |
| `docker-compose logs -f backend` | Tail logs for backend only |
| `docker-compose stop` | Stop all containers without removing |
| `docker-compose down` | Stop and remove all containers and networks |
| `docker-compose restart backend` | Restart a specific service |
| `docker-compose exec db psql -U user -d katims` | Open SQL terminal in database container |

### Database Initialization

The database is automatically initialized when the `db` container starts for the first time.

To re-initialize the database:

1.  Stop and remove containers: `docker-compose down`
2.  Remove the database volume: `docker volume rm katims_postgres_data` (**Warning**: Deletes all data)
3.  Start containers: `docker-compose up -d`

---

## Database Reset & Fresh Start

### ⚠️ WARNING: These operations will DELETE ALL DATA

#### Development (Complete Reset)

**Option 1: Using Docker Volumes (Fastest)**
```bash
# Stop containers and remove data volume
docker-compose down -v

# Remove the named volume (if it exists)
docker volume rm katims_postgres_data 2>/dev/null || true

# Start fresh
docker-compose up -d --build
```

**Option 2: Using Knex CLI**
```bash
cd backend

# Rollback all migrations
npx knex migrate:rollback --all --knexfile knexfile.cjs

# Re-run migrations
npx knex migrate:latest --knexfile knexfile.cjs

# Seed data (development only)
npx knex seed:run --knexfile knexfile.cjs
```

**Option 3: Quick Reset Script**
```bash
# From project root
make db-reset  # If using Makefile
# OR
npm run db:reset  # From backend directory
```

#### Production (⚠️ DANGEROUS - USE WITH EXTREME CAUTION)

**NEVER run these in production without backup!**

```bash
# 1. BACKUP FIRST!
docker-compose exec db pg_dump -U user -d katims > backup_$(date +%Y%m%d_%H%M%S).sql

# 2. Then only if absolutely necessary:
docker-compose down -v
docker volume rm katims_postgres_data
docker-compose up -d --build
```

---

## Migration Workflow (Important!)

### Understanding the Build Process

KatIMS uses **TypeScript** for migrations, but Knex requires **JavaScript**. This means:

1. **Source migrations**: `.ts` files in `backend/src/migrations/`
2. **Compiled migrations**: `.js` files in `backend/dist/migrations/`
3. **Knex looks in**: `dist/migrations/` (configured in `knexfile.cjs`)

### Correct Migration Workflow

**Step 1: Make code changes**
- Edit/create TypeScript migrations in `backend/src/migrations/`
- Edit models, services, controllers

**Step 2: Build the project**
```bash
cd backend
npm run build
```
This compiles `.ts` → `.js` in `dist/` folder.

**Step 3: Run migrations**
```bash
cd backend

# Check status
npx knex migrate:status --knexfile knexfile.cjs

# Run pending migrations
npx knex migrate:latest --knexfile knexfile.cjs
```

### Common Mistake

```bash
# ❌ WRONG: Won't work - no compiled JS files
npx knex migrate:latest --knexfile knexfile.cjs
# Error: "No local knex install found" or migrations not found

# ✅ CORRECT: Build first, then migrate
npm run build
npx knex migrate:latest --knexfile knexfile.cjs
```

### One-Liner for New Migrations

```bash
# From backend directory
npm run build && npx knex migrate:latest --knexfile knexfile.cjs

# Or create an alias in your shell
alias migrate='cd /home/quinter/personal/KatIMS/backend && npm run build && npx knex migrate:latest --knexfile knexfile.cjs'
```

### Environment Variables

The backend reads from `./backend/.env` using the `env_file` property in `docker-compose.yml`.

**Important**: `docker-compose.yml` overrides `DATABASE_URL` to ensure containers communicate correctly within the Docker network.

---

## Running KatIMS without Docker (Manual Setup)

### Prerequisites

-   **Node.js**: Version 18+
-   **PostgreSQL**: Installed and running locally

### 1. Database Setup

Create a PostgreSQL database:

```sql
CREATE USER "user" WITH PASSWORD 'password';
CREATE DATABASE katims OWNER "user";
```

### 2. Backend Setup

```bash
cd backend
npm install
```

Create `.env` file in `backend/` directory:

```dotenv
# backend/.env
PORT=5000
DATABASE_URL=postgres://user:password@localhost:5433/katims

# Admin Configuration
ADMIN_EMAIL=admin@katims.com
ADMIN_PASSWORD=Admin@123
ADMIN_NAME="System Administrator"

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key
JWT_EXPIRES_IN=7d

# Mail Configuration
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USER=your-email@gmail.com
MAIL_PASS=your-app-password
MAIL_FROM="KatIMS <noreply@katims.com>"

FRONTEND_URL=http://localhost:3000
```

Run migrations and seeds:

```bash
cd backend
npm run migrate
npm run seed
```

Start backend:

```bash
npm run dev
```

### 3. Frontend Setup

```bash
cd frontend
npm install
```

Create `.env.local` file:

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:5000/api
```

Build and start:

```bash
npm run build
npm start
```

---

## Docker Deployment Guide

### Architecture Overview

The application consists of four services:

-   **`db`**: PostgreSQL database
-   **`backend`**: Node.js (Express) API server
-   **`frontend`**: Next.js application
-   **`nginx`**: Reverse proxy (optional for production)

### Environment Configuration

Create two environment files in the project root:

#### 1. Database Environment File

```bash
# .env.db
POSTGRES_USER=user
POSTGRES_PASSWORD=password
POSTGRES_DB=katims
```

#### 2. Backend Environment File

```bash
# .env.backend

# Database Connection
DATABASE_URL=postgres://user:password@db:5432/katims

# Application Secrets
JWT_SECRET=your_super_secret_jwt_key_change_in_production
JWT_EXPIRES_IN=7d

# Admin User
ADMIN_EMAIL=admin@katims.com
ADMIN_PASSWORD=your_secure_admin_password
ADMIN_NAME="System Administrator"

# Mail Configuration
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USER=your-email@gmail.com
MAIL_PASS=your-app-password
MAIL_FROM="KatIMS <noreply@katims.com>"

# Frontend URL
FRONTEND_URL=http://localhost:3000
```

### Build and Run

```bash
docker-compose up -d
```

### Application Lifecycle

| Command | Description |
|---------|-------------|
| `docker-compose logs -f` | View all logs |
| `docker-compose logs -f backend` | View backend logs |
| `docker-compose down` | Stop containers (data preserved) |
| `docker-compose down -v` | Stop and remove everything |

---

## Database Migrations

KatIMS uses **Knex.js** for database migrations with TypeScript.

### ⚠️ Critical: Build Before Migrations

**TypeScript migrations must be compiled to JavaScript before running!**

```bash
cd backend

# 1. Build TypeScript to JavaScript
npm run build

# 2. Now run migrations
npx knex migrate:latest --knexfile knexfile.cjs
```

**Why?** Knex looks for migrations in `dist/migrations/` (compiled JavaScript), not `src/migrations/` (TypeScript source).

### How Migrations Work

The `backend/docker-entrypoint.sh` script automatically:

1.  Waits for the database to be ready
2.  **Builds the project** (`npm run build`)
3.  Runs pending migrations (`knex migrate:latest`)
4.  Runs seeds in development only (`knex seed:run`)

### Creating a New Migration

1.  **Ensure Docker containers are running**:

    ```bash
    docker-compose up -d
    ```

2.  **Generate a migration file** (creates TypeScript in src/migrations/):

    ```bash
    cd backend && npx knex migrate:make add_column_to_users --knexfile knexfile.cjs
    ```

    This creates a new file in `backend/src/migrations/`.

3.  **Edit the migration file** (TypeScript):

    ```typescript
    // backend/src/migrations/XXXXXXXXXX_add_column_to_users.ts
    import { Knex } from 'knex';

    export async function up(knex: Knex): Promise<void> {
      return knex.schema.table('users', function(table) {
        table.text('new_column');
      });
    }

    export async function down(knex: Knex): Promise<void> {
      return knex.schema.table('users', function(table) {
        table.dropColumn('new_column');
      });
    }
    ```

4.  **Build and apply the migration**:

    ```bash
    cd backend
    npm run build
    npx knex migrate:latest --knexfile knexfile.cjs
    
    # Or simply restart the backend container (auto-builds & migrates):
    docker-compose restart backend
    ```

### Migration Commands

> **Note**: `docker-compose` commands run from the **project root**. npm scripts run from the **backend** directory.
>
> **Docker must be running** for these commands to work. Start with `docker-compose up -d`, run your command, then stop with `docker-compose down` if desired.

#### Using Docker

| Command | Description |
|---------|-------------|
| `docker-compose exec backend npx knex migrate:status --knexfile knexfile.cjs` | Check migration status |
| `docker-compose exec backend npx knex migrate:latest --knexfile knexfile.cjs` | Apply all pending migrations |
| `docker-compose exec backend npx knex migrate:rollback --knexfile knexfile.cjs` | Rollback last batch |

#### Using npm Scripts (Recommended)

Run from the `backend` directory:

| Command | Description |
|---------|-------------|
| `npm run migrate` | Apply all pending migrations |
| `npm run migrate:rollback` | Rollback last batch |
| `npm run migrate:down` | Migrate down one batch |
| `npm run seed` | Run seeds |
| `npm run db:reset` | Rollback all, migrate latest, and run seeds |

### When to Use Each Command

**Development Only:**
- `npm run migrate:rollback` - Rollback migrations during development
- `npm run migrate:down` - Step back one migration batch
- `npm run seed` - Seed development data
- `npm run db:reset` - Full reset for fresh development environment

**Development & Production:**
- `npm run migrate` - Apply new migrations (safe for both environments)

### Dropping Tables

> **Note**: `docker-compose` commands run from the **project root**. npm scripts run from the **backend** directory.
>
> **Docker must be running** for these commands to work. Start with `docker-compose up -d`, run your command, then stop with `docker-compose down` if desired.

To drop all tables, you have several options:

#### Option 1: Rollback Migrations (Recommended)

Rollback drops tables in the correct order via migrations:

```bash
docker-compose exec backend npx knex migrate:rollback --knexfile knexfile.cjs
```

#### Option 2: Full Database Reset

Drop all tables, re-run migrations, and seed:

```bash
cd backend && npm run db:reset
```

#### Option 3: Direct SQL

Drop tables directly via psql:

```bash
docker-compose exec db psql -U user -d katims -c "DROP TABLE IF EXISTS table1, table2, ... CASCADE;"
```

To drop all tables at once:

```bash
docker-compose exec db psql -U user -d katims -c "
DO \$\$
DECLARE
    r RECORD;
BEGIN
    FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public') LOOP
        EXECUTE 'DROP TABLE IF EXISTS ' || quote_ident(r.tablename) || ' CASCADE';
    END LOOP;
END \$\$;
"
```

Or as a one-liner:

```bash
docker-compose exec -T db psql -U user -d katims -c "SELECT 'DROP TABLE IF EXISTS ' || tablename || ' CASCADE;' FROM pg_tables WHERE schemaname = 'public'" | grep DROP | psql -U user -d katims
```

---

## Production Considerations

1.  **Environment**: Set `NODE_ENV=production` in docker-compose.yml
2.  **Secrets**: Use strong, unique passwords and JWT secrets
3.  **HTTPS**: Configure SSL certificates in nginx for production
4.  **Database**: Use managed PostgreSQL (e.g., AWS RDS, Cloud SQL) for production

### Production Migration Behavior

-   **Migrations**: Always run automatically on container start
-   **Seeds**: Only run in development (`NODE_ENV != production`)

To update foundational data in production:

1.  **Create a migration** (recommended):

    ```bash
    cd backend && npx knex migrate:make add_new_data --knexfile knexfile.cjs
    ```

    In the `up` function, use "upsert" pattern:

    ```javascript
    exports.up = function(knex) {
      return knex('table_name').insert([
        { field: 'value' }
      ]).onConflict('field').merge();
    };
    ```

2.  **Or run specific seed manually**:

    ```bash
    docker-compose exec backend npx knex seed:run --specific=seed_file.js --knexfile knexfile.cjs
    ```

---

## Database Reset Procedures

### ⚠️ WARNING: These operations DELETE ALL DATA

#### DEVELOPMENT - Complete Fresh Start

**Method 1: Docker Volume Reset (Recommended)**
```bash
# Stop everything and remove data
docker-compose down -v

# Remove persistent volume
docker volume rm katims_postgres_data 2>/dev/null || true

# Start fresh (auto-migrates and seeds)
docker-compose up -d --build
```

**Method 2: Knex Reset Commands**
```bash
cd backend

# Rollback all migrations (drops all tables)
npx knex migrate:rollback --all --knexfile knexfile.cjs

# Re-run migrations
npx knex migrate:latest --knexfile knexfile.cjs

# Seed development data
npx knex seed:run --knexfile knexfile.cjs
```

**Method 3: NPM Script (Quickest)**
```bash
cd backend
npm run db:reset
```

This runs: `migrate:rollback --all` → `migrate:latest` → `seed:run`

---

#### PRODUCTION - Reset with Backups

**⚠️ NEVER reset production without proper backups!**

**Step 1: Create Backup**
```bash
# Backup database
docker-compose exec db pg_dump -U user -d katims > backup_$(date +%Y%m%d_%H%M%S).sql

# Verify backup file exists
ls -lh backup_*.sql
```

**Step 2: Only If Absolutely Necessary - Reset**
```bash
# Stop application
docker-compose down

# Remove data volume (DESTRUCTIVE!)
docker volume rm katims_postgres_data

# Start fresh
docker-compose up -d --build

# Restore from backup if needed
docker-compose exec -T db psql -U user -d katims < backup_YYYYMMDD_HHMMSS.sql
```

**Step 3: Restore from Backup**
```bash
# If you need to restore
docker-compose exec -T db psql -U user -d katims < backup_file.sql
```

---

#### Selective Table Reset

**Drop specific tables:**
```bash
# Connect to database
docker-compose exec db psql -U user -d katims

# In psql, drop specific tables:
DROP TABLE IF EXISTS table_name CASCADE;

# Or drop multiple:
DROP TABLE IF EXISTS table1, table2, table3 CASCADE;
```

**Drop ALL tables (keep database):**
```bash
docker-compose exec db psql -U user -d katims -c "
DO \$\$
DECLARE
    r RECORD;
BEGIN
    FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public') LOOP
        EXECUTE 'DROP TABLE IF EXISTS ' || quote_ident(r.tablename) || ' CASCADE';
    END LOOP;
END \$\$;
"

# Then re-run migrations
cd backend
npm run build
npx knex migrate:latest --knexfile knexfile.cjs
```

---

## Troubleshooting

### Migration Fails with "column already exists"

If a migration fails because columns already exist (common when migrating from an existing database), you can resolve this by:

#### Option 1: Manually Mark Migration as Complete

1. Check migration status:
    ```bash
    cd backend && npm run migrate
    ```

2. Check which migrations have run:
    ```bash
    docker-compose exec db psql -U user -d katims -c "SELECT * FROM knex_migrations ORDER BY id;"
    ```

2. Manually insert the failed migration into the migrations table:
   ```bash
   docker-compose exec db psql -U user -d katims -c "INSERT INTO knex_migrations (name, batch) VALUES ('005_add_implementation_fields.js', 2);"
   ```

3. Add any missing columns manually:
   ```bash
   docker-compose exec db psql -U user -d katims -c "ALTER TABLE requisitions ADD COLUMN implementation_completed_by UUID;"
   ```

4. Restart the containers:
   ```bash
   docker-compose down && docker-compose up --build
   ```

#### Option 2: Write Idempotent Migrations

When creating new migrations, always check if columns exist before adding them:

```javascript
// Example idempotent migration
exports.up = async function(knex) {
  // Check if column already exists
  const columnExists = await knex.raw(`
    SELECT column_name FROM information_schema.columns 
    WHERE table_name = 'your_table' AND column_name = 'your_column'
  `);

  if (!columnExists.rows || columnExists.rows.length === 0) {
    await knex.schema.alterTable('your_table', (table) => {
      table.uuid('your_column');
    });
  }
};
```

#### Option 3: Full Database Reset (Development Only)

If you're in development and want a fresh start:
```bash
docker-compose down -v
docker volume rm katims_postgres_data
docker-compose up -d --build
```

> **Warning**: This deletes all data!

---

## Starting Fresh

To completely reset the application:

```bash
docker-compose down -v
docker volume rm katims_postgres_data
docker-compose up -d --build
```

### Access Database

```bash
docker-compose exec db psql -U user -d katims
```

Useful psql commands:
- `\l` - List databases
- `\dt` - List tables
- `\d table_name` - Describe table
- `SELECT * FROM users LIMIT 10;` - View data
- `\q` - Quit

---

## Quick Reference Cheat Sheet

### Daily Development Commands

```bash
# Start development environment
docker-compose up -d

# View logs
docker-compose logs -f backend
docker-compose logs -f frontend

# Make code changes, then build & migrate
cd backend
npm run build
npx knex migrate:latest --knexfile knexfile.cjs

# Quick reset during development
cd backend
npm run db:reset

# Stop everything
docker-compose down
```

### Migration Commands

```bash
cd backend

# Check status
npx knex migrate:status --knexfile knexfile.cjs

# Create new migration
npx knex migrate:make migration_name --knexfile knexfile.cjs

# Build and run (IMPORTANT: Build first!)
npm run build && npx knex migrate:latest --knexfile knexfile.cjs

# Rollback one batch
npx knex migrate:rollback --knexfile knexfile.cjs

# Rollback all
npx knex migrate:rollback --all --knexfile knexfile.cjs
```

### Database Reset Commands

```bash
# DEVELOPMENT - Full reset
docker-compose down -v
docker volume rm katims_postgres_data
docker-compose up -d --build

# PRODUCTION - Backup first
docker-compose exec db pg_dump -U user -d katims > backup_$(date +%Y%m%d_%H%M%S).sql

# Connect to database
docker-compose exec db psql -U user -d katims

# List all tables
\dt

# Describe table structure
\d table_name

# Exit psql
\q
```

### Common Issues & Fixes

**Issue**: "No configuration file found" when running migrations
```bash
# Make sure you're in the backend directory
cd /home/quinter/personal/KatIMS/backend
npx knex migrate:latest --knexfile knexfile.cjs
```

**Issue**: "Migrations not found" or "up to date" when they should run
```bash
# You forgot to build!
cd backend
npm run build  # ← This compiles TypeScript to JavaScript
npx knex migrate:latest --knexfile knexfile.cjs
```

**Issue**: "Cannot find module" errors
```bash
# Reinstall dependencies
cd backend
rm -rf node_modules package-lock.json
npm install
npm run build
```

**Issue**: Database connection refused
```bash
# Make sure database container is running
docker-compose ps
docker-compose logs db

# Restart database
docker-compose restart db
```
