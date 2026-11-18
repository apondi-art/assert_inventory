# KatIMS - Management Information System

KatIMS is a management information system for managing staff, departments, and user roles.

---

## Quick Start

### Option 1: Run with Docker (Recommended)

```bash
docker-compose up -d --build
```

**Access:**
- Frontend: http://localhost
- Backend API: http://localhost/api

### Option 2: Run without Docker

**Prerequisites:**
- Node.js 18+
- PostgreSQL

---

## Running with Docker

### Prerequisites
- Docker
- Docker Compose

### Setup

1. Start all services:
   ```bash
   docker-compose up -d --build
   ```

2. View logs:
   ```bash
   docker-compose logs -f
   ```

3. Stop services:
   ```bash
   docker-compose down
   ```

### Access in Browser

| Service | URL |
|---------|-----|
| Frontend | http://localhost |
| Backend API | http://localhost/api |
| Database | localhost:5432 |

### Useful Commands

| Command | Description |
|---------|-------------|
| `docker-compose up -d --build` | Start & rebuild |
| `docker-compose logs -f backend` | View backend logs |
| `docker-compose exec db psql -U user -d katims` | Database shell |
| `docker-compose down -v` | Remove everything (reset) |

---

## Database Reset (Fresh Start)

### Option 1: Reset with Docker Running

Drop all tables and restart migrations:

```bash
# Drop all tables
docker exec katims_db psql -U user -d katims -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"

# Restart backend (will run migrations + create admin)
docker restart katims_backend
```

### Option 2: Full Reset (Removes Database Volume)

```bash
# Stop and remove containers + volumes
docker-compose down -v

# Start fresh (will run migrations + create admin)
docker-compose up -d
```

### Option 3: Add Test Data Manually

```bash
# Enter database
docker exec -it katims_db psql -U user -d katims

# Create department with available roles
INSERT INTO departments (id, name, description, available_roles) 
VALUES (gen_random_uuid(), 'IT Department', 'IT Department', '["OFFICER", "INITIATOR", "REVIEWER", "APPROVER"]');

# Create user
INSERT INTO users (id, email, password_hash, full_name, role, is_active)
VALUES (gen_random_uuid(), 'user@katims.com', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewY5GyYIbXn8WwW', 'Test User', 'officer', true);

# Add staff with INITIATOR role (replace IDs)
INSERT INTO staff (id, user_id, department_id, position, is_head, roles)
VALUES (gen_random_uuid(), 'USER_ID', 'DEPT_ID', 'Staff', false, '["INITIATOR"]');
```

---

## Running without Docker

### Prerequisites

- Node.js 18+
- PostgreSQL (installed locally)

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

Create `.env` file in `backend/`:

```env
PORT=5000
DATABASE_URL=postgres://user:password@localhost:5432/katims
JWT_SECRET=your-secret-key
JWT_EXPIRES_IN=7d

# Admin (created on first run)
ADMIN_EMAIL=admin@katims.com
ADMIN_PASSWORD=Admin@123
ADMIN_NAME="System Administrator"

# Mail (optional)
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USER=your-email@gmail.com
MAIL_PASS=your-app-password
MAIL_FROM="KatIMS <noreply@katims.com>"

FRONTEND_URL=http://localhost:3000
```

Run migrations and seeds:

```bash
npx knex migrate:latest --knexfile knexfile.cjs
npx knex seed:run --knexfile knexfile.cjs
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

Create `.env.local` in `frontend/`:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
```

Build and start:

```bash
npm run build
npm start
```

### Access in Browser

| Service | URL |
|---------|-----|
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:5000/api |

---

## Default Login

After first run, use:

- **Admin:** admin@example.com / Quinter.abok2023
- **Test User:** user@katims.com / (register via invite or ask to create)

---

## Tech Stack

- **Frontend:** Next.js 16, React 19, Tailwind CSS
- **Backend:** Node.js, Express, Knex.js
- **Database:** PostgreSQL
- **Auth:** JWT
