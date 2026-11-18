
import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Create workflow_categories table
  await knex.schema.createTable('workflow_categories', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('name').notNullable().unique();
    table.string('description');
    table.jsonb('roles').notNullable().defaultTo('[]');
    table.boolean('is_active').notNullable().defaultTo(true);
    table.integer('display_order').notNullable().defaultTo(0);
    table.timestamp('created_at').defaultTo(knex.fn.now());
  });

  // Seed default workflow categories
  const defaultCategories = [
    { 
      name: 'PROJECTS', 
      description: 'Projects & Requisitions Management', 
      roles: JSON.stringify(['OFFICER', 'INITIATOR', 'REVIEWER', 'FINANCE_CONTROLLER', 'IMPLEMENTATION_OFFICER']),
      display_order: 1 
    },
    { 
      name: 'COMPLAINTS', 
      description: 'Complaints Management', 
      roles: JSON.stringify(['COMPLAINT_RECEIVER', 'COMPLAINTS_MANAGER', 'OFFICER', 'COMPLAINTS_DEPARTMENT_HEAD']),
      display_order: 2 
    },
  ];

  await knex('workflow_categories').insert(defaultCategories);

  // Add workflow_category_id to departments
  await knex.schema.alterTable('departments', (table) => {
    table.uuid('workflow_category_id').references('id').inTable('workflow_categories').onDelete('SET NULL');
  });

  // Migrate existing category to workflow_category_id
  const projectsCat = await knex('workflow_categories').where('name', 'PROJECTS').first();
  const complaintsCat = await knex('workflow_categories').where('name', 'COMPLAINTS').first();

  // Check if 'category' column exists before trying to update based on it
  const hasCategory = await knex.schema.hasColumn('departments', 'category');
  const hasWorkflowTypes = await knex.schema.hasColumn('departments', 'workflow_types');

  if (projectsCat && complaintsCat) {
    if (hasCategory) {
      await knex('departments')
        .where('category', 'BOTH')
        .update({ workflow_category_id: null });
      
      await knex('departments')
        .where('category', 'COMPLAINTS')
        .update({ workflow_category_id: complaintsCat.id });
      
      await knex('departments')
        .where('category', 'PROJECTS')
        .update({ workflow_category_id: projectsCat.id });
    } else if (hasWorkflowTypes) {
      // Fallback to workflow_types if category is missing
      await knex('departments')
        .whereRaw("workflow_types @> '[\"COMPLAINTS\"]'::jsonb AND workflow_types @> '[\"PROJECTS\"]'::jsonb")
        .update({ workflow_category_id: null });

      await knex('departments')
        .whereRaw("workflow_types @> '[\"COMPLAINTS\"]'::jsonb AND NOT (workflow_types @> '[\"PROJECTS\"]'::jsonb)")
        .update({ workflow_category_id: complaintsCat.id });

      await knex('departments')
        .whereRaw("workflow_types @> '[\"PROJECTS\"]'::jsonb AND NOT (workflow_types @> '[\"COMPLAINTS\"]'::jsonb)")
        .update({ workflow_category_id: projectsCat.id });
    }
  }

  // Drop old category column if it exists
  if (hasCategory) {
    await knex.schema.alterTable('departments', (table) => {
      table.dropColumn('category');
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  // Drop enum type if it exists (cleanup from previous rollbacks)
  await knex.raw('DROP TYPE IF EXISTS department_category');
  
  // Add back category column
  await knex.schema.alterTable('departments', (table) => {
    table.enum('category', ['PROJECTS', 'COMPLAINTS', 'BOTH'], { useNative: true, enumName: 'department_category' })
      .notNullable()
      .defaultTo('PROJECTS');
  });

  await knex.schema.alterTable('departments', (table) => {
    table.dropColumn('workflow_category_id');
  });

  await knex.schema.dropTableIfExists('workflow_categories');
}
