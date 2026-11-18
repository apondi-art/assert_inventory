#!/bin/bash
# Database setup script for KatIMS
# Run this script with: sudo bash setup_db.sh

echo "Setting up KatIMS database..."

# Create database if it doesn't exist
sudo -u postgres createdb katims 2>/dev/null || echo "Database already exists"

# Create user if it doesn't exist
sudo -u postgres psql -c "CREATE USER katims_user WITH PASSWORD 'katims_pass';" 2>/dev/null || echo "User already exists"

# Grant privileges
sudo -u postgres psql -d katims << 'EOF'
-- Grant all privileges on existing tables
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO katims_user;

-- Grant all privileges on sequences
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO katims_user;

-- Grant privileges on future tables
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO katims_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO katims_user;

-- Change ownership of all existing tables to katims_user
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
        EXECUTE 'ALTER TABLE ' || quote_ident(r.tablename) || ' OWNER TO katims_user';
    END LOOP;
END $$;
EOF

echo "Database setup complete!"
echo "You can now login with:"
echo "  Email: admin@example.com"
echo "  Password: Admin123!"
