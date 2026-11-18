import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Departments table (create first, no foreign key to users yet)
  await knex.schema.createTable('departments', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('name', 255).notNullable();
    table.text('description');
    table.uuid('head_user_id');
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());
  });

  // Users table (no foreign key to departments yet)
  await knex.schema.createTable('users', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('email', 255).unique().notNullable();
    table.string('password_hash', 255).notNullable();
    table.string('full_name', 255).notNullable();
    table.string('phone', 20);
    table.enum('role', ['admin', 'dept_head', 'officer']).notNullable().defaultTo('officer');
    table.uuid('department_id');
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());
  });

  // Add foreign key for departments.head_user_id
  await knex.schema.alterTable('departments', (table) => {
    table.foreign('head_user_id').references('id').inTable('users').onDelete('SET NULL');
  });

  // Add foreign key for users.department_id
  await knex.schema.alterTable('users', (table) => {
    table.foreign('department_id').references('id').inTable('departments').onDelete('SET NULL');
  });

  // Staff table (links users to departments with specific roles)
  await knex.schema.createTable('staff', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('user_id').references('id').inTable('users').onDelete('CASCADE');
    table.uuid('department_id').references('id').inTable('departments').onDelete('CASCADE');
    table.string('position', 255);
    table.boolean('is_head').notNullable().defaultTo(false);
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());
    table.unique(['user_id', 'department_id']);
  });

  // Password resets table
  await knex.schema.createTable('password_resets', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('email', 255).notNullable();
    table.string('token', 255).notNullable();
    table.timestamp('expires_at').notNullable();
    table.boolean('is_used').notNullable().defaultTo(false);
    table.timestamp('created_at').defaultTo(knex.fn.now());
  });

  // Email invitations table
  await knex.schema.createTable('email_invitations', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('email', 255).notNullable();
    table.uuid('department_id').references('id').inTable('departments').onDelete('CASCADE');
    table.string('token', 255).notNullable();
    table.enum('role', ['dept_head', 'officer', 'citizen']).notNullable().defaultTo('citizen');
    table.boolean('is_used').notNullable().defaultTo(false);
    table.timestamp('expires_at').notNullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('departments', (table) => {
    table.dropForeign(['head_user_id']);
  });
  
  await knex.schema.alterTable('users', (table) => {
    table.dropForeign(['department_id']);
  });
  
  await knex.schema.dropTableIfExists('email_invitations');
  await knex.schema.dropTableIfExists('password_resets');
  await knex.schema.dropTableIfExists('staff');
  await knex.schema.dropTableIfExists('users');
  await knex.schema.dropTableIfExists('departments');
}
