import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Migrate DEPARTMENT_OFFICER role to OFFICER in staff table
  const staffWithOldRole = await knex('staff').whereRaw("roles::text LIKE '%DEPARTMENT_OFFICER%'");
  
  for (const staff of staffWithOldRole) {
    const currentRoles = typeof staff.roles === 'string' ? JSON.parse(staff.roles) : staff.roles;
    const newRoles = currentRoles.map((role: string) => 
      role === 'DEPARTMENT_OFFICER' ? 'OFFICER' : role
    );
    
    // Remove duplicates if they now have both OFFICER and DEPARTMENT_OFFICER
    const uniqueRoles = [...new Set(newRoles)];
    
    await knex('staff')
      .where({ id: staff.id })
      .update({ roles: JSON.stringify(uniqueRoles) });
  }
  
  // Update workflow_categories for COMPLAINTS
  const complaintsCategory = await knex('workflow_categories')
    .where({ name: 'COMPLAINTS' })
    .first();
    
  if (complaintsCategory) {
    const currentRoles = typeof complaintsCategory.roles === 'string' 
      ? JSON.parse(complaintsCategory.roles) 
      : complaintsCategory.roles;
      
    const newRoles = currentRoles.map((role: string) => 
      role === 'DEPARTMENT_OFFICER' ? 'OFFICER' : role
    );
    
    const uniqueRoles = [...new Set(newRoles)];
    
    await knex('workflow_categories')
      .where({ id: complaintsCategory.id })
      .update({ roles: JSON.stringify(uniqueRoles) });
  }
  
  // Update departments that have DEPARTMENT_OFFICER in available_roles
  const departmentsWithOldRole = await knex('departments')
    .whereRaw("available_roles::text LIKE '%DEPARTMENT_OFFICER%'");
    
  for (const dept of departmentsWithOldRole) {
    const currentRoles = typeof dept.available_roles === 'string' 
      ? JSON.parse(dept.available_roles) 
      : dept.available_roles;
      
    const newRoles = currentRoles.map((role: string) => 
      role === 'DEPARTMENT_OFFICER' ? 'OFFICER' : role
    );
    
    const uniqueRoles = [...new Set(newRoles)];
    
    await knex('departments')
      .where({ id: dept.id })
      .update({ available_roles: JSON.stringify(uniqueRoles) });
  }
}

export async function down(knex: Knex): Promise<void> {
  // Reverse migration: convert OFFICER back to DEPARTMENT_OFFICER for complaint-related entries
  // Note: This is a destructive operation and may not perfectly restore the original state
  
  // Revert workflow_categories
  const complaintsCategory = await knex('workflow_categories')
    .where({ name: 'COMPLAINTS' })
    .first();
    
  if (complaintsCategory) {
    const currentRoles = typeof complaintsCategory.roles === 'string' 
      ? JSON.parse(complaintsCategory.roles) 
      : complaintsCategory.roles;
      
    // Only convert if OFFICER exists and DEPARTMENT_OFFICER doesn't
    if (currentRoles.includes('OFFICER') && !currentRoles.includes('DEPARTMENT_OFFICER')) {
      const newRoles = currentRoles.map((role: string) => 
        role === 'OFFICER' ? 'DEPARTMENT_OFFICER' : role
      );
      
      await knex('workflow_categories')
        .where({ id: complaintsCategory.id })
        .update({ roles: JSON.stringify(newRoles) });
    }
  }
}
