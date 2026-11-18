/* eslint-disable no-undef */
require('dotenv').config({ path: '/home/hila/work/KatIMS/backend/.env' });
const config = require('/home/hila/work/KatIMS/backend/knexfile.cjs');
const db = require('knex')(config.development);

async function clean() {
  const tables = [
    'notifications',
    'milestone_activity',
    'milestone_documents',
    'project_milestones',
    'payment_documents',
    'project_payments',
    'project_notes',
    'project_reports',
    'project_implementations',
    'project_documents',
    'project_activity',
    'projects',
    'requisition_audit',
    'requisitions',
    'staff',
    'email_invitations',
    'password_resets',
    'departments',
  ];
  for (const t of tables) {
    const n = await db(t).del();
    if (n > 0) console.log(`  Deleted ${n} rows from ${t}`);
  }
  const deleted = await db('users').whereNot({ role: 'admin' }).del();
  if (deleted > 0) console.log(`  Deleted ${deleted} non-admin users`);
  const [{ count }] = await db('users').where({ role: 'admin' }).count('id as count');
  console.log(`\nDone. ${count} admin user(s) remain.`);
  await db.destroy();
}

clean().catch(e => { console.error('Error:', e.message); process.exit(1); });
