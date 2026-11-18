/* eslint-disable no-undef */
/* eslint-disable no-unused-vars */
require('dotenv').config();
const config = require('./knexfile.cjs');
const _db = require('knex')(config.development);

async function run() {
  console.log('--- Manually Triggering Daily Background Jobs ---');
  
  try {
    // NOTE: This script assumes 'npm run build' has been executed.
    
    console.log('1. Checking for delayed projects...');
    // We call the service directly from compiled dist
    const { NotificationService } = require('./dist/services/notification.service.js');
    await NotificationService.checkDelayedProjects();
    
    console.log('2. Checking for stagnant requisitions...');
    await NotificationService.checkStagnantRequisitions();
    
    console.log('\nSuccess: Daily checks completed.');
    process.exit(0);
  } catch (err) {
    console.error('\nError running jobs:', err);
    process.exit(1);
  }
}

run();
