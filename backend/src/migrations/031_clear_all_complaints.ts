import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Delete all data from complaint-related tables in correct order (respecting foreign keys)
  await knex('complaint_activity').del();
  await knex('complaint_attachments').del();
  await knex('complaints').del();
  
  console.log('All complaint data has been cleared successfully');
}

export async function down(_knex: Knex): Promise<void> {
  // This is a destructive operation, cannot be undone
  console.log('Warning: This migration clears all complaint data and cannot be reversed');
}