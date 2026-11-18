
import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Create sequence for complaint number
  await knex.raw('CREATE SEQUENCE complaint_number_seq;');

  // Create complaints table
  await knex.schema.createTable('complaints', table => {
    table.increments('id').primary();
    table.string('complaint_number').unique().notNullable();
    table.jsonb('citizen_contact');
    table.text('description').notNullable();
    table.jsonb('location');
    table.enum('status', ['submitted', 'assigned', 'in_progress', 'resolved', 'closed'], { useNative: true, enumName: 'complaint_status' }).notNullable().defaultTo('submitted');
    table.uuid('department_id').references('id').inTable('departments').onDelete('SET NULL');
    table.uuid('assigned_to_officer_id').references('id').inTable('staff').onDelete('SET NULL');
    table.uuid('created_by_receiver_id').references('id').inTable('staff').onDelete('SET NULL');
    table.uuid('assigned_by_manager_id').references('id').inTable('staff').onDelete('SET NULL');
    table.timestamps(true, true);
  });

  // Create complaint_attachments table
  await knex.schema.createTable('complaint_attachments', table => {
    table.increments('id').primary();
    table.integer('complaint_id').unsigned().notNullable().references('id').inTable('complaints').onDelete('CASCADE');
    table.string('file_path').notNullable();
    table.string('description');
    table.enum('type', ['submission', 'proof_of_resolution'], { useNative: true, enumName: 'attachment_type' }).notNullable().defaultTo('submission');
    table.timestamps(true, true);
  });

  // Create complaint_activity table
  await knex.schema.createTable('complaint_activity', table => {
    table.increments('id').primary();
    table.integer('complaint_id').unsigned().notNullable().references('id').inTable('complaints').onDelete('CASCADE');
    table.uuid('actor_id').references('id').inTable('staff').onDelete('SET NULL');
    table.string('action').notNullable();
    table.text('comment');
    table.timestamps(true, true);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('complaint_activity');
  await knex.schema.dropTableIfExists('complaint_attachments');
  await knex.schema.dropTableIfExists('complaints');
  await knex.raw('DROP SEQUENCE IF EXISTS complaint_number_seq;');

  await knex.raw('DROP TYPE complaint_status');
  await knex.raw('DROP TYPE attachment_type');
}
