import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Remove REVIEWER from all staff records
  const staff = await knex('staff').whereRaw("roles::text LIKE '%REVIEWER%'");
  
  for (const s of staff) {
    const roles = (s.roles as string[]).filter(r => r !== 'REVIEWER');
    await knex('staff')
      .where({ id: s.id })
      .update({ roles: JSON.stringify(roles) });
  }
  
  // Remove from departments.available_roles
  const departments = await knex('departments').whereNotNull('available_roles');
  
  for (const dept of departments) {
    const roles = (dept.available_roles as string[]).filter(r => r !== 'REVIEWER');
    await knex('departments')
      .where({ id: dept.id })
      .update({ available_roles: JSON.stringify(roles) });
  }
}

export async function down(_knex: Knex): Promise<void> {
  // Not reversible - would need backup data
  console.log('Migration to remove REVIEWER role is not reversible');
}
