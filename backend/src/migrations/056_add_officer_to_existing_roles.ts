import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Some staff were assigned specific roles (e.g. IMPLEMENTATION_OFFICER) but were
  // never given the base OFFICER role. OFFICER is the default role every non-head
  // staff member should have — other roles are additive on top of it.
  const staff = await knex('staff')
    .select('id', 'roles')
    .whereNot({ is_head: true })
    .whereNotNull('roles')
    .whereRaw("roles::text != '[]'")
    .whereRaw("NOT roles::jsonb @> '[\"OFFICER\"]'::jsonb");

  for (const record of staff) {
    const currentRoles: string[] = typeof record.roles === 'string'
      ? JSON.parse(record.roles)
      : record.roles;

    await knex('staff')
      .where({ id: record.id })
      .update({
        roles: JSON.stringify(['OFFICER', ...currentRoles]),
        updated_at: knex.fn.now(),
      });
  }
}

export async function down(_knex: Knex): Promise<void> {
  // Reversing this is destructive — we cannot know which OFFICER entries were added
  // by this migration vs. ones that were already there. Intentionally a no-op.
}
