# KatIMS Backend

The backend for KatIMS is a REST API built with Node.js, Express.js, and Knex.js for interacting with the PostgreSQL database.

## Responsibilities

-   Provides API endpoints for managing users, staff, departments, and authentication.
-   Handles business logic and data validation.
-   Connects to the PostgreSQL database for data persistence.
-   Manages database schema through migrations and seeding.

---

## Local Development (Without Docker)

This guide is for running the backend service directly on your local machine.

### Prerequisites

-   Node.js (v18 or later)
-   A running PostgreSQL instance

### 1. Setup Database

Ensure your PostgreSQL server is running. Create a user and a database for the application.

```sql
-- Example SQL commands:
CREATE USER katims_user WITH PASSWORD 'your_password';
CREATE DATABASE katims_db OWNER katims_user;
```

### 2. Install Dependencies

```bash
cd backend
npm install
```

### 3. Configure Environment

Create a `.env` file in the `backend/` directory. You can copy the example file to get started:

```bash
cp .env.example .env
```

Now, edit your `.env` file and update the variables, especially `DATABASE_URL` to point to your local PostgreSQL instance.

**Example `.env` for local development:**
```env
PORT=5000
DATABASE_URL=postgres://katims_user:your_password@localhost:5432/katims_db
JWT_SECRET=a-very-strong-and-secret-key
JWT_EXPIRES_IN=7d

# Admin user to be created on first run
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=your-secure-admin-password
ADMIN_NAME="System Administrator"

# Mail server configuration (e.g., Gmail)
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USER=your-email@gmail.com
MAIL_PASS=your-gmail-app-password
MAIL_FROM="KatIMS <noreply@yourdomain.com>"

# URL for links in emails
FRONTEND_URL=http://localhost:3000
```

### 4. Run Migrations and Seeds

Before starting the server, run the database migrations to set up the schema. You can also run seeds to populate the database with initial data.

```bash
npx knex migrate:latest --knexfile knexfile.cjs
npx knex seed:run --knexfile knexfile.cjs
```

### 5. Start the Server

```bash
npm run dev
```

The backend server will start (usually on port 5000) and will be ready to accept connections from the frontend.

---

## API Endpoints

The API routes are defined in `src/routes/`. The main routes are mounted with an `/api` prefix in `src/index.ts`.

-   **/api/auth**: Authentication routes (login, register, password reset).
-   **/api/departments**: CRUD operations for departments.
-   **/api/staff**: CRUD operations for staff members and invitations.

## Database

The database schema is managed via Knex migrations, located in the `migrations/` directory. Seed data for development is located in the `seeds/` directory.
