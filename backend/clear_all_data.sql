-- Truncate all tables in the database
-- Run this with: psql $DATABASE_URL -f clear_all_data.sql

DO $$
DECLARE
    r RECORD;
BEGIN
    -- Disable foreign key checks temporarily
    SET session_replication_role = 'replica';
    
    -- Truncate all tables in public schema
    FOR r IN (
        SELECT tablename 
        FROM pg_tables 
        WHERE schemaname = 'public'
        AND tablename NOT LIKE 'knex_%'  -- Keep Knex migration tables
    ) LOOP
        EXECUTE 'TRUNCATE TABLE ' || quote_ident(r.tablename) || ' CASCADE';
        RAISE NOTICE 'Truncated table: %', r.tablename;
    END LOOP;
    
    -- Re-enable foreign key checks
    SET session_replication_role = 'origin';
    
    RAISE NOTICE 'All data has been cleared successfully!';
END $$;

-- Reset sequences (optional - uncomment if needed)
-- DO $$
-- DECLARE
--     r RECORD;
-- BEGIN
--     FOR r IN (
--         SELECT sequencename 
--         FROM pg_sequences 
--         WHERE schemaname = 'public'
--     ) LOOP
--         EXECUTE 'ALTER SEQUENCE ' || quote_ident(r.sequencename) || ' RESTART WITH 1';
--     END LOOP;
-- END $$;