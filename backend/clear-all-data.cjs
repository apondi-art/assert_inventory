/* global process, console */
// clear-all-data.js
// Run this script to clear all data from the database
// Usage: node clear-all-data.js

require('dotenv').config();
const knex = require('knex');

const db = knex({
  client: 'pg',
  connection: process.env.DATABASE_URL,
  pool: { min: 1, max: 1 }
});

async function clearAllData() {
  try {
    console.log('⚠️  WARNING: This will delete ALL data from the database!');
    console.log('Tables that will be cleared:');
    
    // Get all tables
    const tables = await db
      .select('tablename')
      .from('pg_tables')
      .where('schemaname', 'public')
      .whereNot('tablename', 'like', 'knex_%');
    
    tables.forEach(t => console.log(`  - ${t.tablename}`));
    
    console.log('\n⌛ Clearing data...\n');
    
    // Disable foreign key checks
    await db.raw('SET session_replication_role = replica');
    
    // Truncate all tables
    for (const table of tables) {
      await db.raw(`TRUNCATE TABLE "${table.tablename}" CASCADE`);
      console.log(`✓ Cleared: ${table.tablename}`);
    }
    
    // Re-enable foreign key checks
    await db.raw('SET session_replication_role = origin');
    
    console.log('\n✅ All data has been cleared successfully!');
    console.log('\nNote: Admin user will be recreated on next server restart.');
    
  } catch (error) {
    console.error('❌ Error clearing data:', error.message);
    process.exit(1);
  } finally {
    await db.destroy();
  }
}

// Run the script
clearAllData();