/* eslint-disable */
const knex = require('knex');
const knexConfig = require('../knexfile.cjs');

const db = knex(knexConfig.production);

async function resetDatabase() {
  try {
    console.log('Starting database reset...');
    
    // Disable foreign key checks
    await db.raw('SET session_replication_role = replica');
    console.log('Foreign key checks disabled');
    
    // Get all tables except migration tables
    const tables = await db.raw(`
      SELECT tablename 
      FROM pg_tables 
      WHERE schemaname = 'public'
      AND tablename NOT IN ('knex_migrations', 'knex_migrations_lock')
    `);
    
    console.log(`Found ${tables.rows.length} tables to truncate`);
    
    // Truncate each table
    for (const { tablename } of tables.rows) {
      try {
        await db.raw(`TRUNCATE TABLE "${tablename}" CASCADE`);
        console.log(`✓ Truncated: ${tablename}`);
      } catch (err) {
        console.error(`✗ Failed to truncate ${tablename}:`, err.message);
      }
    }
    
    // Re-enable foreign key checks
    await db.raw('SET session_replication_role = DEFAULT');
    console.log('Foreign key checks re-enabled');
    
    console.log('\n✅ Database reset complete!');
    console.log('Tables are now empty. Run migrations to recreate schema if needed.');
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  } finally {
    await db.destroy();
  }
}

resetDatabase();
