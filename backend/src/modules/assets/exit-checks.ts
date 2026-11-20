import { registerExitCheck } from '../iam/users.service.js';

/**
 * Block deactivation while the user holds assets in custody or has open tag requests.
 * Called by deactivateUser() as part of the exit clearance check.
 */
export function registerAssetExitChecks(): void {
  registerExitCheck(async (db, userId) => {
    const blockers: string[] = [];

    // Assets currently signed out to this user
    const held = await db('assets.asset')
      .where({ custodian_id: userId })
      .whereIn('lifecycle_status', ['active', 'signed_out'])
      .count('id as n')
      .first<{ n: string }>();
    if (Number(held?.n) > 0) {
      blockers.push(`User has ${held!.n} asset(s) in custody — hand back before deactivation`);
    }

    // Open (draft / in_approval) tag requests initiated by this user
    const openTags = await db('tagging.tag_request')
      .where({ created_by: userId })
      .whereIn('state', ['draft', 'in_approval'])
      .count('id as n')
      .first<{ n: string }>();
    if (Number(openTags?.n) > 0) {
      blockers.push(`User has ${openTags!.n} open tag request(s) — resolve before deactivation`);
    }

    // Draft registrations initiated by this user that are still unsubmitted
    const drafts = await db('assets.registration')
      .where({ created_by: userId, state: 'draft' })
      .count('id as n')
      .first<{ n: string }>();
    if (Number(drafts?.n) > 0) {
      blockers.push(`User has ${drafts!.n} draft asset registration(s) — submit or cancel before deactivation`);
    }

    return blockers;
  });
}
