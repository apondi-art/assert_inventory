import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Backfill OFFICER role for staff records that have null or empty roles.
  // These are staff who were created before the default role logic was in place.
  // Dept heads are excluded — their position already identifies them.
  await knex('staff')
    .whereNot({ is_head: true })
    .where(function () {
      this.whereNull('roles')
        .orWhereRaw("roles::text = '[]'")
        .orWhereRaw("roles::text = 'null'");
    })
    .update({
      roles: JSON.stringify(['OFFICER']),
      updated_at: knex.fn.now(),
    });
}

export async function down(_knex: Knex): Promise<void> {
  // Reversing a backfill is destructive — we can't know which records
  // originally had null/empty roles vs. ones that had OFFICER legitimately.
  // This is intentionally a no-op.
}
