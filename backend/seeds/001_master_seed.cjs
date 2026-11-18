const bcrypt = require('bcryptjs');

/**
 * Master Seed File for KatIMS - Admin Only
 * Clears all data and re-creates only the Admin user from .env
 */
exports.seed = async function(knex) {
  // 1. Clear existing data in reverse order of dependencies
  console.log('Clearing existing data...');
  const tables = [
    'asset_transactions',
    'asset_condition_history',
    'asset_documents',
    'assets',
    'notifications',
    'project_activity',
    'project_notes',
    'project_payments',
    'project_milestones',
    'project_documents',
    'project_reports',
    'projects',
    'requisition_audit',
    'requisitions',
    'staff',
    'users',
    'departments',
  ];
  
  for (const table of tables) {
    try {
      await knex(table).del();
    } catch (e) {
      // Table doesn't exist, skip
      console.log(`Note: Could not clear table ${table} (might not exist or other error): ${e.message}`);
    }
  }

  // 2. Create Admin User
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin123!';
  const adminHashedPassword = await bcrypt.hash(adminPassword, 12);

  console.log('Seeding admin...');
  try {
    const [adminUser] = await knex('users').insert({
      email: adminEmail,
      password_hash: adminHashedPassword,
      full_name: process.env.ADMIN_NAME || 'System Administrator',
      role: 'admin',
      is_active: true,
    }).returning('*');
    
    console.log('Admin seeded successfully:', adminUser.email);
  } catch (err) {
    console.error('Error seeding admin:', err.message);
  }

  console.log('Seed completed successfully (Admin only).');
};
