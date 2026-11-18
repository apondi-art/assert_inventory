# KatIMS: Fly.io → Render + Vercel Migration Guide

Move the KatIMS backend to **Render** and frontend to **Vercel**.  
Database stays on **Supabase** (which you already have).  
Everything is **free**. Zero code changes required.

---

## Full Picture

| Part | Where | Cost |
|------|-------|------|
| Backend (Express) | Render | Free |
| Database (Postgres) | Supabase (already yours) | Free |
| Frontend (Next.js) | Vercel | Free |
| Keep backend + DB awake | UptimeRobot | Free |

---

## Step 1: Get Your Supabase DATABASE_URL

You already have Supabase for KatIMS — just grab the connection string.

1. Open your browser and go to:
   ```
   https://supabase.com
   ```

2. Click **Sign In** and log in to your account.

3. You will see your projects dashboard. Click on your **KatIMS project**.

4. On the left sidebar, click **Settings** (the gear icon at the very bottom).

5. In the Settings menu, click **Database**.

6. Scroll down until you see a section called **Connection string**.

7. You will see tabs: `URI`, `PSQL`, `SQLAlchemy`, etc. Click **URI**.

8. Below that you will see two options:
   - **Session pooler** (port 5432)
   - **Transaction pooler** (port 6543)

   Click **Transaction pooler** and copy the connection string. It looks like this:
   ```
   postgresql://postgres.abcdefghijklm:YourPassword@aws-0-eu-west-1.pooler.supabase.com:6543/postgres
   ```

9. **Important:** Replace `[YOUR-PASSWORD]` in the string with your actual Supabase database password. If you forgot your password, go to **Settings → Database → Reset database password**.

10. Save this string somewhere safe — this is your `DATABASE_URL`. You will paste it in Step 2.

---

## Step 2: Deploy the Backend on Render

### 2a. Create a Render account

1. Open your browser and go to:
   ```
   https://render.com
   ```

2. Click the **Get Started for Free** button.

3. Click **Continue with GitHub** — this is the easiest option since your code is on GitHub.

4. GitHub will ask you to authorize Render. Click **Authorize Render**.

5. You are now on the Render dashboard. It looks like an empty page with a **New +** button at the top right.

### 2b. Create a new Web Service

1. Click the **New +** button at the top right.

2. A dropdown appears. Click **Web Service**.

3. Render asks you to connect a repository. You will see a list of your GitHub repos.
   - If you don't see your repos, click **Configure account** and give Render access to your KatIMS repo.

4. Find `KatIMS` in the list and click **Connect**.

5. You are now on the configuration page. Fill it in exactly like this:

   | Field | What to type |
   |-------|-------------|
   | **Name** | `katims-backend` |
   | **Root Directory** | `backend` |
   | **Environment** | Click the dropdown → select `Docker` |
   | **Region** | Select the one closest to you (e.g. `Frankfurt (EU Central)` for Kenya/Africa users) |
   | **Branch** | `main` |
   | **Instance Type** | Select `Free` |

   > When you set Root Directory to `backend` and Environment to `Docker`, Render will find your `backend/Dockerfile` automatically.

6. **Do not click Deploy yet** — scroll down to add environment variables first.

### 2c. Add environment variables

Scroll down on the same page until you see **Environment Variables**.

Click **Add Environment Variable** for each one below. Type the key on the left and the value on the right:

| Key | Value |
|-----|-------|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | *(paste your Supabase URL from Step 1)* |
| `JWT_SECRET` | *(generate one — see note below)* |
| `JWT_EXPIRES_IN` | `7d` |
| `ADMIN_EMAIL` | *(your admin email, e.g. `admin@katito.org`)* |
| `ADMIN_PASSWORD` | *(a strong password e.g. `Admin@katims2024!`)* |
| `ADMIN_NAME` | `Administrator` |
| `MAIL_HOST` | `smtp.gmail.com` |
| `MAIL_PORT` | `587` |
| `MAIL_USER` | *(your Gmail address e.g. `katims@gmail.com`)* |
| `MAIL_PASS` | *(your Gmail App Password — see note below)* |
| `MAIL_FROM` | `KatIMS <katims@gmail.com>` |
| `FRONTEND_URL` | `https://katims.vercel.app` |
| `PORT` | `5000` |

**How to generate JWT_SECRET:**  
Open your terminal and run:
```bash
openssl rand -base64 32
```
Copy the output (it looks like `K8zP3mN9xQ2wR5tY7uI0oL1aS4dF6gH`). Use that as your `JWT_SECRET`.

**How to get Gmail App Password:**
1. Go to [myaccount.google.com](https://myaccount.google.com)
2. Click **Security** on the left.
3. Under "How you sign in to Google", make sure **2-Step Verification** is ON. If not, turn it on first.
4. Go to [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)
5. Under "App name" type `KatIMS` and click **Create**.
6. Google shows you a 16-character password like `abcd efgh ijkl mnop`.
7. Copy it (without spaces) and use it as `MAIL_PASS`.

### 2d. Deploy

1. After adding all environment variables, scroll back to the top and click **Create Web Service**.

2. Render starts building. You will see a log stream. The build takes **3–5 minutes** the first time.

3. Watch the logs. You will see output from your `docker-entrypoint.sh`:
   ```
   ==========================================
     KatIMS Backend Starting
     Environment: production
   ==========================================
   📦 Checking dependencies...
   ✅ Found migrations directory
   🔄 Running database migrations...
   ✅ Migrations completed successfully.
   🚀 Starting application...
   Server running on port 5000
   ```

4. When you see **"Server running on port 5000"**, the backend is live.

5. At the top of the page you will see your backend URL. It looks like:
   ```
   https://katims-backend.onrender.com
   ```
   Copy this URL — you need it in Step 3.

6. **Test it:** Open a new browser tab and visit:
   ```
   https://katims-backend.onrender.com
   ```
   You should see: `API is running...`

   Then visit:
   ```
   https://katims-backend.onrender.com/db-test
   ```
   You should see: `{"message":"Database connected successfully","time":"2024-..."}`

   If you see this, your backend and database are working perfectly.

---

## Step 3: Deploy the Frontend on Vercel

### 3a. Create a Vercel account

1. Open your browser and go to:
   ```
   https://vercel.com
   ```

2. Click **Sign Up**.

3. Click **Continue with GitHub**.

4. GitHub asks you to authorize Vercel. Click **Authorize Vercel**.

5. Vercel asks what you plan to use it for. Select **Personal** and click **Continue**.

6. You are now on the Vercel dashboard.

### 3b. Import your project

1. Click the **Add New...** button at the top right.

2. Click **Project**.

3. You will see a list of your GitHub repositories. Find `KatIMS` and click **Import**.

4. Vercel shows a configuration page. Fill it in:

   | Field | What to do |
   |-------|-----------|
   | **Project Name** | Type `katims-frontend` |
   | **Framework Preset** | Leave as `Next.js` (auto-detected) |
   | **Root Directory** | Click **Edit** → type `frontend` → click **Continue** |

### 3c. Add environment variables

On the same page, scroll down to **Environment Variables**. Click to expand it.

Add these two variables:

**First variable:**
- Key: `NEXT_PUBLIC_API_URL`
- Value: `https://katims-backend.onrender.com/api`

  *(Replace `katims-backend.onrender.com` with your actual Render URL from Step 2d)*

**Second variable:**
- Key: `NEXT_PUBLIC_BACKEND_URL`
- Value: `https://katims-backend.onrender.com`

  *(Same Render URL, without `/api` this time)*

### 3d. Deploy

1. Click **Deploy**.

2. Vercel builds your Next.js app. This takes **2–3 minutes**.

3. When it finishes, you see a congratulations screen with a preview of your app.

4. Your frontend URL looks like:
   ```
   https://katims.vercel.app
   ```
   or
   ```
   https://katims-frontend.vercel.app
   ```

5. Click **Continue to Dashboard** to see your project.

6. **Test it:** Click the URL — your KatIMS login page should open.

---

## Step 4: Keep Everything Awake with UptimeRobot

**Why this matters:**
- Render free tier puts your backend to sleep after 15 minutes of no requests — first request takes 30–50 seconds to wake up.
- Supabase free tier pauses your database after 7 days of no activity.
- UptimeRobot pings your backend every 14 minutes — this keeps both Render and Supabase alive because every ping triggers a database query.

**UptimeRobot is completely free** — no credit card, no trial, no hidden charges.

### 4a. Create a UptimeRobot account

1. Open your browser and go to:
   ```
   https://uptimerobot.com
   ```

2. Click **Register for FREE**.

3. Fill in your name, email, and password. Click **Register**.

4. Check your email and confirm your account.

5. Log in. You are now on the UptimeRobot dashboard.

### 4b. Add a monitor

1. Click the green **+ Add New Monitor** button.

2. A form slides in from the right. Fill it in:

   | Field | What to type |
   |-------|-------------|
   | **Monitor Type** | Select `HTTP(s)` |
   | **Friendly Name** | `KatIMS Backend` |
   | **URL** | `https://katims-backend.onrender.com` |
   | **Monitoring Interval** | Select `14 minutes` from the dropdown |

3. Click **Create Monitor**.

4. You will see your monitor listed with a green **UP** badge. 

That is it. UptimeRobot now pings your backend every 14 minutes automatically, forever, for free. Both Render and Supabase will stay alive 24/7.

**Bonus:** UptimeRobot sends you an email alert if your backend ever goes down unexpectedly.

---

## Step 5: Update FRONTEND_URL on Render

Now that you have your Vercel URL, update the backend so email links work correctly:

1. Go to [render.com](https://render.com) and open your `katims-backend` service.

2. Click **Environment** in the left menu.

3. Find `FRONTEND_URL` in the list.

4. Click the **Edit** (pencil) icon next to it.

5. Change the value from `https://katims.vercel.app` to your **actual** Vercel URL (e.g. `https://katims-frontend.vercel.app`).

6. Click **Save Changes**.

7. Render automatically redeploys the backend with the new value. Wait for it to finish (watch the Logs tab).

---

## Step 6: Verify Everything Works

Open each of these in your browser and tick them off one by one:

- [ ] **Backend health check**
  ```
  https://katims-backend.onrender.com
  ```
  Expected: `API is running...`

- [ ] **Database health check**
  ```
  https://katims-backend.onrender.com/db-test
  ```
  Expected: `{"message":"Database connected successfully","time":"..."}`

- [ ] **Frontend loads**  
  Open your Vercel URL. Expected: KatIMS login page renders.

- [ ] **Login works**  
  Log in with the `ADMIN_EMAIL` and `ADMIN_PASSWORD` you set in Step 2c.

- [ ] **Check for CORS errors**  
  After logging in, press `F12` → click **Network** tab → refresh the page. There should be no red requests showing `CORS` errors.

- [ ] **Email works**  
  Click "Forgot Password" on the login page, enter your admin email, and check that the reset email arrives. The link in the email should point to your Vercel URL — not the Fly.io URL.

- [ ] **File upload works**  
  Go to any project or asset and try uploading a document. It should succeed.

- [ ] **UptimeRobot is green**  
  Open [uptimerobot.com](https://uptimerobot.com) → your monitor should show **UP** in green.

---

## Step 7: Shut Down Fly.io

Only do this after **all** checkboxes in Step 6 are ticked.

```bash
# Destroy the backend app
fly apps destroy katims-backend

# Destroy the frontend app
fly apps destroy katims-frontend

# If you had a Fly Postgres app, destroy it last
fly apps destroy <your-fly-postgres-app-name>
```

Type `y` to confirm each one. This stops any Fly.io billing immediately.

---

## Cost Summary

| Service | What it does | Monthly cost |
|---------|-------------|-------------|
| Render | Runs your Express backend | **$0** |
| Supabase | PostgreSQL database | **$0** |
| Vercel | Hosts your Next.js frontend | **$0** |
| UptimeRobot | Keeps Render + Supabase awake | **$0** |
| **Total** | | **$0/month** |

---

## Common Issues

| Symptom | Likely cause | Fix |
|---------|-------------|-----|
| Render build fails | Dockerfile error | Check Render logs for the exact error line |
| Migrations fail on deploy | Wrong `DATABASE_URL` | Go to Render → Environment → check the Supabase URL is correct and has no typo |
| Login returns 500 error | Missing environment variable | Go to Render → Environment → make sure all 14 variables are set |
| Frontend shows blank page or error | Wrong `NEXT_PUBLIC_API_URL` | Go to Vercel → Settings → Environment Variables → update to Render URL |
| Email links point to Fly URL | `FRONTEND_URL` not updated | Update in Render Environment to your Vercel URL (Step 5) |
| CORS error in browser | `FRONTEND_URL` doesn't match Vercel URL | Make sure the value in Render exactly matches your Vercel URL including `https://` |
| Backend takes 30–50 seconds to respond | Render went to sleep | Set up UptimeRobot (Step 4) |
| Supabase project paused | 7 days no activity | UptimeRobot in Step 4 prevents this — set it up |
| `SSL error` on database | Supabase needs SSL | Your `knexfile.cjs` already handles this automatically — no action needed |
