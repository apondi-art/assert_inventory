import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Remove workflow_category_id from departments table
  const hasColumn = await knex.schema.hasColumn('departments', 'workflow_category_id');
  if (hasColumn) {
    await knex.schema.alterTable('departments', (table) => {
      table.dropColumn('workflow_category_id');
    });
  }

  // Drop workflow_categories table
  const hasTable = await knex.schema.hasTable('workflow_categories');
  if (hasTable) {
    await knex.schema.dropTable('workflow_categories');
  }
}

export async function down(knex: Knex): Promise<void> {
  // Recreate workflow_categories table
  await knex.schema.createTable('workflow_categories', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('name').notNullable().unique();
    table.string('description');
    table.jsonb('roles').notNullable().defaultTo('[]');
    table.boolean('is_active').notNullable().defaultTo(true);
    table.integer('display_order').notNullable().defaultTo(0);
    table.timestamp('created_at').defaultTo(knex.fn.now());
  });

  // Add workflow_category_id back to departments
  await knex.schema.alterTable('departments', (table) => {
    table.uuid('workflow_category_id').references('id').inTable('workflow_categories').onDelete('SET NULL');
  });
}
