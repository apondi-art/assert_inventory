import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('requisitions', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('requisition_number', 100).unique().notNullable();
    table.uuid('department_id').references('id').inTable('departments').onDelete('CASCADE');
    table.text('item_description').notNullable();
    table.integer('quantity').notNullable();
    table.string('unit', 50).notNullable();
    table.decimal('estimated_budget', 15, 2).notNullable();
    table.text('justification').notNullable();
    table.uuid('requested_by').references('id').inTable('users').onDelete('CASCADE');
    table.uuid('approved_by').references('id').inTable('users').onDelete('SET NULL');
    table.enum('status', ['pending', 'approved', 'rejected', 'awarded']).notNullable().defaultTo('pending');
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('requisitions');
}
