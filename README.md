# KatIMS - Kathrineberg Information Management System

KatIMS is a modern, containerized web application designed for managing municipal information, including staff, departments, and user roles. It features a Next.js frontend, a Node.js/Express backend, a PostgreSQL database, and an Nginx reverse proxy.

## Tech Stack

- **Frontend**: Next.js, React, Tailwind CSS
- **Backend**: Node.js, Express.js, Knex.js
- **Database**: PostgreSQL
- **Containerization**: Docker, Docker Compose
- **Reverse Proxy**: Nginx

---

## Project Structure

```
.
├── backend/        # Node.js REST API
├── docker-compose.yml # Docker orchestrator
├── docs/           # Additional documentation
├── frontend/       # Next.js web application
└── nginx/          # Nginx configuration
```

---

## Getting Started (Docker - Recommended)

This is the recommended way to run the project for development. The Docker setup is self-contained and handles all service connections automatically.

### Prerequisites

- Docker
- Docker Compose

### Setup

1.  **Clone the repository**

2.  **Configure Environment Variables**:
    -   Copy `backend/.env.example` to `backend/.env`.
    -   Fill in the required values, especially for `ADMIN_PASSWORD` and your mail server configuration.

3.  **Build and Run**:
    ```bash
    docker-compose up -d --build
    ```
    This command will build the images for the frontend and backend, and start all the services in the background.

### Accessing the Application

Once the services are running, you can access them at the following URLs:

-   **Main Application**: [http://localhost](http://localhost)
-   **Backend API (via proxy)**: [http://localhost/api](http://localhost/api)

The first time you run the application, a default admin user will be created using the credentials you provided in `backend/.env`.

### Useful Docker Commands

-   **View Logs**:
    ```bash
    docker-compose logs -f <service_name>
    # e.g., docker-compose logs -f frontend
    ```

-   **Stop Services**:
    ```bash
    docker-compose down
    ```

-   **Reset Database**:
    To completely reset the database, stop the services and remove the Docker volume.
    ```bash
    docker-compose down
    docker volume rm katims_postgres_data
    ```

---

## Local Development (Without Docker)

For developers who prefer to run services locally without Docker.

This setup requires running the frontend and backend servers separately and ensuring they can communicate with each other and a local PostgreSQL instance.

For detailed instructions, please see the documentation in the respective service directories:

-   [**Backend Local Development Guide**](./backend/README.md)
-   [**Frontend Local Development Guide**](./frontend/README.md)

