
import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Create complaint_categories table
  await knex.schema.createTable('complaint_categories', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('name', 100).notNullable().unique();
    table.text('description');
    table.boolean('is_active').notNullable().defaultTo(true);
    table.integer('display_order').notNullable().defaultTo(0);
    table.timestamp('created_at').defaultTo(knex.fn.now());
  });

  // Seed default categories
  const defaultCategories = [
    { name: 'infrastructure', description: 'Roads, bridges, street lights, drainage', display_order: 1 },
    { name: 'sanitation', description: 'Waste collection, illegal dumping, sewage', display_order: 2 },
    { name: 'public_service', description: 'Government services, permits, licensing', display_order: 3 },
    { name: 'other', description: 'Other complaints not in above categories', display_order: 4 },
  ];

  await knex('complaint_categories').insert(defaultCategories);

  // Add new columns to complaints table
  await knex.schema.alterTable('complaints', (table) => {
    table.uuid('category_id').references('id').inTable('complaint_categories').onDelete('SET NULL');
    table.enum('priority', ['low', 'medium', 'high', 'urgent'], { useNative: true, enumName: 'complaint_priority' }).notNullable().defaultTo('medium');
    table.text('resolution');
    table.timestamp('resolved_at');
    table.uuid('resolved_by').references('id').inTable('staff').onDelete('SET NULL');
    table.timestamp('closed_at');
    table.uuid('closed_by').references('id').inTable('staff').onDelete('SET NULL');
    table.jsonb('resolution_documents');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('complaints', (table) => {
    table.dropColumn('category_id');
    table.dropColumn('priority');
    table.dropColumn('resolution');
    table.dropColumn('resolved_at');
    table.dropColumn('resolved_by');
    table.dropColumn('closed_at');
    table.dropColumn('closed_by');
    table.dropColumn('resolution_documents');
  });

  await knex.schema.dropTableIfExists('complaint_categories');
  await knex.raw('DROP TYPE IF EXISTS complaint_priority');
}
