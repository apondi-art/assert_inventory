# KatIMS Deployment Guide for Fly.io

This guide outlines the steps to deploy the KatIMS application (Backend + Frontend) to Fly.io, connecting to your Supabase database.

## Prerequisites

1.  **Fly.io Account:** Sign up at [fly.io](https://fly.io/).
2.  **Fly CLI:** Install the Fly CLI tool.
    *   **macOS/Linux:** `curl -L https://fly.io/install.sh | sh`
    *   **Windows (PowerShell):** `iwr https://fly.io/install.ps1 -useb | iex`
3.  **Login:** Run `fly auth login` in your terminal.
4.  **Supabase Connection String:** Get this from your Supabase dashboard (Project Settings > Database > Connection String). Use the **Transaction Mode (Port 6543)** string for serverless environments.

---

## Part 1: Backend Deployment (API)

The backend handles the API logic and connects to your external Supabase database.

### 1. Initialize the Backend App
Navigate to the backend directory:
```bash
cd backend
```

Run the launch command:
```bash
fly launch
```

**Follow the prompts:**
*   **App Name:** Choose a unique name (e.g., `katims-api`).
*   **Region:** Select the region closest to your Supabase database (e.g., if Supabase is in AWS London, choose `lhr`).
*   **Database:** Select **No** (since you are using Supabase).
*   **Redis:** Select **No**.
*   **Deploy now?** Select **No** (we need to set secrets first).

### 2. Create Storage Volume
Since uploads are local, you must create a persistent volume to store files safely.
```bash
# Create a 1GB volume named 'katims_data' in your chosen region (e.g., lhr)
fly volumes create katims_data --size 1 --region lhr
```
*Make sure the region matches what you chose in step 1.*

### 3. Set Environment Secrets
Configure your production secrets, including the Supabase connection string.

```bash
fly secrets set \
  DATABASE_URL="postgres://postgres.xxxx:password@aws-0-region.pooler.supabase.com:6543/postgres?pgbouncer=true" \
  ADMIN_EMAIL="admin@example.com" \
  ADMIN_PASSWORD="StartStrongPassword123!" \
  ADMIN_NAME="System Administrator" \
  JWT_SECRET="generate-a-long-random-string-here" \
  NODE_ENV="production"
```
*   **Important:** Paste your actual Supabase connection string inside the quotes for `DATABASE_URL`.

### 4. Deploy the Backend
Now deploy the application:
```bash
fly deploy
```

### 5. Verify Backend
*   **Migrations:** The app is configured to automatically run database migrations on startup using your Supabase connection.
*   **Admin User:** The app will check if an admin exists. If not, it will create one using the credentials you provided in step 3. *It will NOT overwrite the password if the admin already exists.*
*   **Check Logs:**
    ```bash
    fly logs
    ```
    Look for "Database is up and running" and "Server running on port 5000".

---

## Part 2: Frontend Deployment (Next.js)

### 1. Initialize the Frontend App
Navigate to the frontend directory:
```bash
cd ../frontend
```

Run the launch command:
```bash
fly launch
```

**Follow the prompts:**
*   **App Name:** Choose a unique name (e.g., `katims-web`).
*   **Region:** Select the **same region** as your backend.
*   **Database:** Select **No**.
*   **Redis:** Select **No**.
*   **Deploy now?** Select **No**.

### 2. Configure Backend Connection
The frontend needs to know where the backend API is located.

Run this command to point your frontend to your deployed backend:

```bash
fly secrets set NEXT_PUBLIC_BACKEND_URL="https://katims-backend.fly.dev"
```

### 3. Deploy the Frontend
```bash
fly deploy
```

---

## Part 3: Final Verification

1.  **Open the App:**
    ```bash
    fly open
    ```
    (Or visit `https://<YOUR-FRONTEND-APP-NAME>.fly.dev` in your browser).

2.  **Login as Admin:**
    *   **Email:** The `ADMIN_EMAIL` you set in Part 1.
    *   **Password:** The `ADMIN_PASSWORD` you set in Part 1.

3.  **Test Functionality:**
    *   Navigate to the Dashboard.
    *   Try creating a department or user to verify database connectivity.

---

## Troubleshooting

### Connectivity Issues
If the app cannot connect to Supabase:
1.  Check that your Supabase project allows connections from all IPs (`0.0.0.0/0`) or verify Fly.io's IP ranges if you restricted it.
2.  Ensure you are using the **Transaction Pooler (port 6543)** connection string if you run into connection limit errors.
3.  Double-check the password in the `DATABASE_URL`.

### Migration Issues
If migration fails:
```bash
cd backend
fly logs
```
You can manually run migrations via SSH if needed:
```bash
fly ssh console
# Inside the console:
/app/docker-entrypoint.sh npx knex migrate:latest --knexfile knexfile.cjs
```

---

## Running Migrations in Production

When deploying new features that include database migrations, follow these steps:

### Method 1: Automatic Migrations (On Startup)
The backend is configured to run migrations automatically when the app starts. Simply deploy:
```bash
cd backend
fly deploy
```

### Method 2: Manual Migrations (SSH)
If you need to run migrations manually or check migration status:

**Check pending migrations:**
```bash
fly ssh console --app katims-backend --command "/app/node_modules/.bin/knex migrate:status --knexfile /app/knexfile.cjs"
```

**Run pending migrations:**
```bash
fly ssh console --app katims-backend --command "/app/node_modules/.bin/knex migrate:latest --knexfile /app/knexfile.cjs"
```

**Interactive SSH session:**
```bash
fly ssh console --app katims-backend
cd /app
npx knex migrate:status
npx knex migrate:latest
```

### Important Migration Notes

⚠️ **Backup First:** Always backup your production database before running migrations, especially for destructive migrations.

**Recent Major Migrations:**
- `032_remove_approver_role.ts` - Removes APPROVER role from all staff
- `033_update_requisition_status.ts` - Updates requisition workflow statuses
- `034_remove_workflow_categories.ts` - Removes workflow categories system

**Troubleshooting Migration Failures:**
If a migration fails:
1. Check logs: `fly logs --app katims-backend`
2. Verify database connection string is correct
3. Ensure the migration file doesn't have syntax errors
4. For stuck migrations, you may need to manually rollback: `npx knex migrate:rollback`

**Checking Migration Status:**
To see if migrations are up to date:
```bash
fly ssh console --app katims-backend --command "/app/node_modules/.bin/knex migrate:status --knexfile /app/knexfile.cjs"
```

Successful output will show:
```
Using environment: production
Already up to date
```

---

## 🗑️ Reset Production Database (⚠️ DESTRUCTIVE)

**WARNING:** This will permanently DELETE ALL DATA including users, departments, requisitions, projects, complaints, and all records. This action cannot be undone!

Only use this when you need to start completely fresh (e.g., initial setup, major schema changes, or testing).

### ✅ Quick Reference (Copy-Paste These)

**Easiest way to reset everything:**
```bash
# 1. Drop all tables
fly ssh console --app katims-backend -C "npx knex migrate:rollback --all --knexfile knexfile.cjs"

# 2. Recreate tables
fly ssh console --app katims-backend -C "npx knex migrate:latest --knexfile knexfile.cjs"

# 3. Create admin user (from your secrets)
fly ssh console --app katims-backend -C "npx knex seed:run --knexfile knexfile.cjs"
```

**Admin credentials will be:**
- Email: Value of `ADMIN_EMAIL` secret
- Password: Value of `ADMIN_PASSWORD` secret
- Name: Value of `ADMIN_NAME` secret

### Method 1: Truncate All Tables via Node.js Script (Recommended)

This is the fastest method and preserves your migration history:

```bash
# Step 1: Copy the reset script to the container
fly ssh sftp shell --app katims-backend
# Then type: put backend/scripts/reset-db.cjs /app/scripts/reset-db.cjs
# Then type: exit

# Step 2: Run the reset script (truncates all data but keeps schema)
fly ssh console --app katims-backend --command "cd /app && node scripts/reset-db.cjs"

# Step 3: Verify migrations are still intact
fly ssh console --app katims-backend --command "/app/node_modules/.bin/knex migrate:status --knexfile /app/knexfile.cjs"
```

**What this does:**
- Truncates all 31 tables (removes all data)
- Preserves migration history (knex_migrations table)
- Keeps database schema intact
- Admin user will be recreated on next app startup

### Method 2: Reset via Supabase Dashboard (Recommended for Supabase Users)

This is the cleanest method if you're using Supabase:

1. Go to your [Supabase Dashboard](https://app.supabase.com)
2. Select your project → **SQL Editor** (in the left sidebar)
3. Run this SQL:
   ```sql
   DROP SCHEMA public CASCADE;
   CREATE SCHEMA public;
   ```
4. Back in your terminal, run migrations:
   ```bash
   fly ssh console --app katims-backend --command "/app/node_modules/.bin/knex migrate:latest --knexfile /app/knexfile.cjs"
   ```

**Advantages:**
- ✅ Complete fresh start (drops ALL tables including those outside migrations)
- ✅ No SSH file transfers needed
- ✅ Fast and reliable
- ✅ Works regardless of container tools

### Method 3: Rollback All Migrations (Recommended for Quick Reset)

**This is the easiest method** for clearing all data and starting fresh. Use these exact commands:

```bash
# Step 1: Rollback all migrations (drops all tables)
fly ssh console --app katims-backend -C "npx knex migrate:rollback --all --knexfile knexfile.cjs"

# Step 2: Re-run all migrations (recreates all tables)
fly ssh console --app katims-backend -C "npx knex migrate:latest --knexfile knexfile.cjs"

# Step 3: Seed admin user (optional - creates admin from .env secrets)
fly ssh console --app katims-backend -C "npx knex seed:run --knexfile knexfile.cjs"
```

**Or run all three as one-liner:**
```bash
fly ssh console --app katims-backend -C "npx knex migrate:rollback --all --knexfile knexfile.cjs" && \
fly ssh console --app katims-backend -C "npx knex migrate:latest --knexfile knexfile.cjs" && \
fly ssh console --app katims-backend -C "npx knex seed:run --knexfile knexfile.cjs"
```

**What this does:**
- Drops ALL tables (complete data deletion)
- Recreates tables from migration files
- Seeds admin user from Fly.io secrets (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`)
- Only seed file `001_master_seed.cjs` runs (creates admin only)

**Note:** This only drops tables created by Knex migrations. Tables created manually won't be removed.

### After Reset

The app will automatically create a new admin user on next startup using the credentials from your `ADMIN_EMAIL` and `ADMIN_PASSWORD` secrets.

---

## 🌱 Managing Seed Files

Seed files are located in `backend/seeds/` and run in alphabetical order.

### Current Seed Files

**Production seeds (safe to run):**
- `001_master_seed.cjs` - Creates admin user ONLY from environment variables

**⚠️ DELETED - No longer included:**
- ~~`002_dept_heads.cjs`~~ - Created test department heads
- ~~`003_finance_controller.cjs`~~ - Created test finance controller  
- ~~`004_activate_pm.cjs`~~ - Created test project manager

### Seeding Admin from .env / Secrets

The admin user is created from these environment variables:
- `ADMIN_EMAIL` - Admin login email
- `ADMIN_PASSWORD` - Admin login password
- `ADMIN_NAME` - Admin display name

**On Fly.io, set these as secrets:**
```bash
fly secrets set ADMIN_EMAIL="admin@yourdomain.com"
fly secrets set ADMIN_PASSWORD="YourSecurePassword123!"
fly secrets set ADMIN_NAME="System Administrator"
```

**To seed only the admin (no test data):**
```bash
fly ssh console --app katims-backend -C "npx knex seed:run --knexfile knexfile.cjs"
```

This will:
1. Clear all existing data from all tables
2. Create ONLY the admin user from your secrets
3. No test users or sample data will be created

---

## 📋 Common Fly Commands to Remember

| What | Command |
| :--- | :--- |
| **List secrets** | `fly secrets list` |
| **Set a secret** | `fly secrets set KEY="value"` |
| **Delete a secret** | `fly secrets unset KEY` |
| **Deploy app** | `fly deploy` |
| **See logs** | `fly logs` |
| **Check status** | `fly status` |
| **Open app in browser** | `fly open` |
| **🗑️ Reset DB (rollback all)** | `fly ssh console --app katims-backend -C "npx knex migrate:rollback --all --knexfile knexfile.cjs"` |
| **🗑️ Reset DB (recreate)** | `fly ssh console --app katims-backend -C "npx knex migrate:latest --knexfile knexfile.cjs"` |
| **🌱 Seed admin only** | `fly ssh console --app katims-backend -C "npx knex seed:run --knexfile knexfile.cjs"` |
| **Check migrations** | `fly ssh console --app katims-backend -C "npx knex migrate:status --knexfile knexfile.cjs"` |

---

## Production Database Operations (Fly.io)

When deploying to Fly.io, you may need to reset or clear the production database. Here are the common operations:

### Prerequisites

- Fly.io CLI installed and authenticated
- Access to the Fly.io app (backend app name: `katims-backend`)

### Reset Database (Drop & Recreate All Tables)

**⚠️ WARNING: This will permanently delete ALL data in production!**

To completely reset the database (rollback all migrations and re-run them):

```bash
# Step 1: Rollback all migrations (drops all tables)
fly ssh console --app katims-backend -C "npx knex migrate:rollback --all --knexfile knexfile.cjs"

# Step 2: Re-run all migrations (recreates all tables)
fly ssh console --app katims-backend -C "npx knex migrate:latest --knexfile knexfile.cjs"
```

Or as a combined one-liner:
```bash
fly ssh console --app katims-backend -C "npx knex migrate:rollback --all --knexfile knexfile.cjs" && \
fly ssh console --app katims-backend -C "npx knex migrate:latest --knexfile knexfile.cjs"
```

### Alternative: Just Clear Data (Keep Schema)

If you want to keep the table structure but delete all data:

```bash
fly ssh console --app katims-backend -C "psql \$DATABASE_URL -c \"DO \\\$\\\$ DECLARE r RECORD; BEGIN FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE 'knex_%') LOOP EXECUTE 'TRUNCATE TABLE ' || quote_ident(r.tablename) || ' CASCADE'; END LOOP; END \\\$\\\$;\""
```

### Available npm Scripts

The following database scripts are available in `backend/package.json`:

- `npm run migrate` - Run pending migrations
- `npm run migrate:rollback` - Rollback last batch of migrations
- `npm run migrate:down` - Rollback single migration
- `npm run seed` - Run seed files
- `npm run db:reset` - Rollback all + migrate + seed (use with caution in production)

### Verify App Status

To check if your app is running:
```bash
fly status --app katims-backend
fly status --app katims-frontend
```
