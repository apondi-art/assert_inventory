# Getting Started with the Backend

This document outlines how to run and test the backend application.

## 1. Prerequisites

Before you begin, ensure you have the following installed:

*   **Node.js**: [https://nodejs.org/](https://nodejs.org/)
*   **npm** (comes with Node.js)
*   **Docker** (for running PostgreSQL locally): [https://www.docker.com/get-started](https://www.docker.com/get-started)

## 2. Setup Database (PostgreSQL)

The project uses PostgreSQL as its database. You can easily start a local instance using Docker.

1.  Navigate to the project root directory:
    ```bash
    cd /home/quinter/KatIMS
    ```
2.  Start the PostgreSQL container:
    ```bash
    docker-compose down && docker-compose up -d
    ```
    This will start a PostgreSQL server on port `5432`. The database name is `katims`, username `user`, and password `password` (as defined in `docker-compose.yml`).

## 3. Install Backend Dependencies

1.  Navigate to the backend directory:
    ```bash
    cd /home/quinter/KatIMS/backend
    ```
2.  Install all required Node.js dependencies:
    ```bash
    npm install
    ```

## 4. Environment Configuration

The backend uses a `.env` file for configuration. A `.env` file has been created for you at `backend/.env` with the following content:

```
PORT=5000
DATABASE_URL=postgres://user:password@localhost:5432/katims
```

You can modify these values if your database setup differs (e.g., if you're not using Docker or have different credentials).

## 5. Running the Backend

To start the backend server in development mode (with live reloading):

1.  Ensure you are in the `backend` directory:
    ```bash
    cd /home/quinter/KatIMS/backend
    ```
2.  Run the development script:
    ```bash
    npm run dev
    ```
    The server will typically run on `http://localhost:5000`.

## 6. Testing the Backend

### Initial Connectivity Test

Once the backend is running, you can test its basic functionality and database connection:

1.  **API Root Test:** Open your web browser or use a tool like `curl` to access:
    ```
    http://localhost:5000/
    ```
    You should see the message: `API is running...`

2.  **Database Connection Test:** Open your web browser or use `curl` to access:
    ```
    http://localhost:5000/db-test
    ```
    You should receive a JSON response similar to this, indicating a successful database connection:
    ```json
    {
      "message": "Database connected successfully",
      "time": "2026-02-10T12:00:00.000Z"
    }
    ```

### Writing Unit Tests (Future)

For more comprehensive testing, you would typically write unit and integration tests. This project is set up to support TypeScript, so you might use testing frameworks like `Jest` or `Mocha` with `Chai`.

*(Instructions for setting up a testing framework can be added here once specific testing requirements are defined.)*
