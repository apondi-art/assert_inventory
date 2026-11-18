#!/bin/bash

# KatIMS Feature Test Script
# This script resets the database, seeds new data, and runs background jobs.

echo "--- KatIMS Reset & Test Setup ---"

# 1. Backend: Clean and Seed
echo "Step 1: Cleaning and Seeding Database..."
cd backend
node clean_db.cjs
cp seeds/004_comprehensive_seed.cjs dist/seeds/
npx knex seed:run --knexfile knexfile.cjs --specific 004_comprehensive_seed.cjs

# 2. Backend: Build (ensure services are up to date)
echo "Step 2: Building Backend..."
npm run build

# 3. Backend: Trigger Proactive Monitoring Jobs
echo "Step 3: Triggering Daily Monitoring Jobs (Delays & Stagnant Alerts)..."
node run_jobs.cjs

cd ..

echo ""
echo "--- Verification Checklist ---"
echo "1. File Security: Try accessing /uploads/projects/... directly in browser (should fail/404)."
echo "2. Delay Monitoring: Project 'PRJ-DELAYED-001' should now be status 'delayed'."
echo "3. Stagnant Alerts: Admin/Dept Head should have a notification for 'REQ-STAGNANT-001'."
echo "4. Activity Log: Check project detail page for 'PRJ-DELAYED-001' -> Activity tab should show auto-delay log."
echo "5. Reports: Go to Reports -> Procurement/Progress/Financial and try the new CSV export buttons."
echo "6. Termination: Try to cancel/terminate a project; it now requires a reason and a document."
echo ""
echo "Setup complete. Ready for testing."
