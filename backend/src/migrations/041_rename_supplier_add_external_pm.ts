import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Rename supplier_name to company_name
  await knex.schema.alterTable('projects', (table) => {
    table.renameColumn('supplier_name', 'company_name');
  });

  // Add external project manager fields
  await knex.schema.alterTable('projects', (table) => {
    table.string('external_pm_name').nullable();
    table.string('external_pm_contact').nullable();
  });
}

export async function down(knex: Knex): Promise<void> {
  // Revert column rename
  await knex.schema.alterTable('projects', (table) => {
    table.renameColumn('company_name', 'supplier_name');
  });

  // Remove external PM fields
  await knex.schema.alterTable('projects', (table) => {
    table.dropColumn('external_pm_name');
    table.dropColumn('external_pm_contact');
  });
}
