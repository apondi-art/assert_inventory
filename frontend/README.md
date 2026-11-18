# KatIMS Frontend

The frontend for KatIMS is a modern web application built with Next.js, React, and Tailwind CSS.

## Responsibilities

-   Provides the user interface for interacting with the KatIMS system.
-   Handles user authentication and session management.
-   Communicates with the backend API to fetch and display data.
-   Provides different dashboard views for different user roles (Admin, Department Head, etc.).

---

## Local Development (Without Docker)

This guide is for running the frontend service directly on your local machine, connecting to a locally running backend instance.

### Prerequisites

-   Node.js (v18 or later)
-   A running instance of the [KatIMS Backend](../backend).

### 1. Install Dependencies

```bash
cd frontend
npm install
```

### 2. Configure Environment

The frontend uses Next.js's development proxy to forward API requests to the backend. This is configured in `next.config.ts`.

By default, the proxy will forward requests to `http://localhost:5000`, which is the default for the backend running locally.

If your backend is running on a different URL, create a `.env.local` file in the `frontend/` directory and set the `NEXT_PUBLIC_BACKEND_URL` variable.

**Example `.env.local`:**
```env
# This is only needed if your backend is NOT on http://localhost:5000
NEXT_PUBLIC_BACKEND_URL=http://localhost:5001
```

The `NEXT_PUBLIC_API_URL` should generally be left as `/api`, as the proxy handles the rewriting.

### 3. Start the Server

```bash
npm run dev
```

The frontend development server will start on [http://localhost:3000](http://localhost:3000).

When you access the app this way, any API calls made by the frontend to `/api/...` will be automatically proxied to your backend server. For example, a request to `/api/auth/login` will be sent to `http://localhost:5000/api/auth/login`.

---

## Project Structure

-   **/app**: The main application routes (using Next.js App Router).
    -   **/app/dashboard**: Protected routes and layouts for authenticated users.
    -   **/app/login**: Public login page.
-   **/components**: Reusable React components.
    -   **/components/ui**: Generic UI components like `Button`, `Card`, `Dialog`.
-   **/contexts**: React Context providers, such as `AuthContext` for managing user sessions.
-   **/lib**: Helper functions, API clients (`api.ts`), and type definitions (`types.ts`).

---

## Environment Variables

-   `NEXT_PUBLIC_API_URL`: The base path for API calls. Should be `/api`.
-   `NEXT_PUBLIC_BACKEND_URL`: (Optional, for local development) The full URL of the backend server. Defaults to `http://localhost:5000`. This is used by the development proxy.