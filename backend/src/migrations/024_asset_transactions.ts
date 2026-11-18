import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Add lifecycle status to assets
  await knex.raw("CREATE TYPE asset_lifecycle_status AS ENUM ('active', 'disposed', 'retired', 'maintenance');");
  await knex.schema.alterTable('assets', table => {
    table.specificType('status', 'asset_lifecycle_status').notNullable().defaultTo('active');
  });

  // Create transaction types and statuses
  await knex.raw("CREATE TYPE asset_transaction_type AS ENUM ('transfer', 'disposal', 'lease', 'retirement');");
  await knex.raw("CREATE TYPE asset_transaction_status AS ENUM ('initiated', 'reviewed', 'awaiting_acceptance', 'completed', 'rejected');");

  // Create generic asset_transactions table
  await knex.schema.createTable('asset_transactions', table => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('asset_id').notNullable().references('id').inTable('assets').onDelete('CASCADE');
    table.specificType('type', 'asset_transaction_type').notNullable();
    table.specificType('status', 'asset_transaction_status').notNullable().defaultTo('initiated');
    
    // Movement tracking
    table.uuid('from_dept_id').references('id').inTable('departments').onDelete('SET NULL').nullable();
    table.uuid('to_dept_id').references('id').inTable('departments').onDelete('SET NULL').nullable();
    
    // State machine actors
    table.uuid('initiated_by').references('id').inTable('users').onDelete('SET NULL').nullable();
    table.timestamp('initiated_at').defaultTo(knex.fn.now());
    
    table.uuid('reviewed_by').references('id').inTable('users').onDelete('SET NULL').nullable();
    table.timestamp('reviewed_at').nullable();
    
    table.uuid('accepted_by').references('id').inTable('users').onDelete('SET NULL').nullable();
    table.timestamp('accepted_at').nullable();
    
    // Notes and Memos
    table.text('reason').nullable(); // Initiator justification
    table.text('admin_notes').nullable(); // Reviewer notes
    
    // Link to documents (memos/justifications)
    // We will use asset_documents but link them via metadata or separate mapping if needed
    // For now, we'll add a memo_file_path to enforce the requirement in issue #57
    table.string('memo_file_path').nullable();

    table.timestamps(true, true);
  });

  // Data migration: Move data from asset_transfer_requests to asset_transactions
  // Note: We'll do this carefully. 
  // Map TransferRequestStatus -> asset_transaction_status
  // 'pending' -> 'initiated'
  // 'awaiting_acceptance' -> 'awaiting_acceptance'
  // 'approved' -> 'completed'
  // 'rejected' -> 'rejected'

  const transfers = await knex('asset_transfer_requests').select('*');
  for (const t of transfers) {
    let newStatus: string;
    switch(t.status) {
      case 'pending': newStatus = 'initiated'; break;
      case 'awaiting_acceptance': newStatus = 'awaiting_acceptance'; break;
      case 'approved': newStatus = 'completed'; break;
      case 'rejected': newStatus = 'rejected'; break;
      default: newStatus = 'initiated';
    }

    await knex('asset_transactions').insert({
      asset_id: t.asset_id,
      type: 'transfer',
      status: newStatus,
      from_dept_id: t.from_dept_id,
      to_dept_id: t.to_dept_id,
      initiated_by: t.requested_by,
      initiated_at: t.created_at,
      reviewed_by: t.reviewed_by,
      reviewed_at: t.reviewed_at,
      accepted_by: t.accepted_by,
      accepted_at: t.accepted_at,
      reason: t.reason,
      admin_notes: t.admin_notes,
      created_at: t.created_at,
      updated_at: t.created_at
    });
  }

  // Drop the old table
  await knex.schema.dropTableIfExists('asset_transfer_requests');
}

export async function down(knex: Knex): Promise<void> {
  // Recreate asset_transfer_requests if needed for rollback
  await knex.schema.createTable('asset_transfer_requests', table => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('asset_id').notNullable().references('id').inTable('assets').onDelete('CASCADE');
    table.uuid('from_dept_id').references('id').inTable('departments').onDelete('SET NULL').nullable();
    table.uuid('to_dept_id').references('id').inTable('departments').onDelete('SET NULL').nullable();
    table.uuid('requested_by').references('id').inTable('users').onDelete('SET NULL').nullable();
    table.text('reason').nullable();
    table.specificType('status', 'transfer_request_status').notNullable().defaultTo('pending');
    table.uuid('reviewed_by').references('id').inTable('users').onDelete('SET NULL').nullable();
    table.timestamp('reviewed_at').nullable();
    table.text('admin_notes').nullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
    // Also include 023's additions so that 023's down can drop them
    table.uuid('accepted_by').nullable().references('id').inTable('users').onDelete('SET NULL');
    table.timestamp('accepted_at').nullable();
  });

  // Drop the new stuff
  await knex.schema.dropTableIfExists('asset_transactions');
  await knex.schema.alterTable('assets', table => {
    table.dropColumn('status');
  });
  await knex.raw('DROP TYPE IF EXISTS asset_transaction_status;');
  await knex.raw('DROP TYPE IF EXISTS asset_transaction_type;');
  await knex.raw('DROP TYPE IF EXISTS asset_lifecycle_status;');
}
