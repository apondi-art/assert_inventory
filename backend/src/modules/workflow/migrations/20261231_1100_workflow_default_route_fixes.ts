import type { Knex } from 'knex';

/**
 * Default approval routes are installed once, by the reference seed, and only when a document type has no route.
 * Later fixes to the defaults in `contracts/workflow-defaults.ts` therefore never reached an existing database,
 * which kept routes whose approvers can never act (every request lands in the exception queue):
 *
 *  - OWN  step 1 was FACC, but approving needs assets.transfer.approve (DACO only).
 *  - MNT  step 2 was a FACC "approve", which needs assets.registration.approve (DACO only).
 *  - REQ  MSK at county scope never matches a storekeeper, whose role is scoped to a store.
 *  - TAG  only AMUO could approve; the default now lets HAMU approve too.
 *
 * Each route is replaced ONLY when the active one is still the untouched seed version (no author) with exactly the
 * steps that were shipped. A route the County has edited is left alone. The fix is a new route version, like an edit
 * on the Workflows screen, so documents already in approval keep the version they started on.
 *
 * The step lists are written out here, not imported, so this migration means the same thing whatever the defaults
 * become later.
 */

interface Step { name: string; roles: string[]; scope: string; kind: string; sla: number }
interface Fix { documentType: string; routeName: string; from: Step[]; to: Step[] }

const daco: Step = { name: 'Departmental approval', roles: ['DACO'], scope: 'initiator_department', kind: 'approve', sla: 48 };
const hamu: Step = { name: 'Head of AMU approval', roles: ['HAMU'], scope: 'county', kind: 'validate', sla: 48 };

export const FIXES: Fix[] = [
  {
    documentType: 'OWN', routeName: 'Change the owning department — default',
    from: [{ name: 'Finance approval', roles: ['FACC'], scope: 'county', kind: 'approve', sla: 72 }, hamu],
    to: [
      { name: 'Current owner release', roles: ['DACO'], scope: 'initiator_department', kind: 'approve', sla: 48 },
      { name: 'New owner acceptance', roles: ['DACO'], scope: 'receiving_department', kind: 'accept', sla: 48 },
      hamu,
    ],
  },
  {
    documentType: 'MNT', routeName: 'Major maintenance or refurbishment — default',
    from: [daco, { name: 'Finance approval', roles: ['FACC'], scope: 'county', kind: 'approve', sla: 72 }],
    to: [daco, { name: 'Finance endorsement', roles: ['FACC'], scope: 'county', kind: 'endorse', sla: 72 }],
  },
  {
    documentType: 'REQ', routeName: 'Request stock from a store — default',
    from: [{ name: 'Requisition review', roles: ['MSK'], scope: 'county', kind: 'approve', sla: 24 }],
    to: [{ name: 'Requisition review', roles: ['MSK'], scope: 'role_only', kind: 'approve', sla: 24 }],
  },
  {
    documentType: 'TAG', routeName: 'Issue or replace a tag — default',
    from: [{ name: 'AMU Officer approval', roles: ['AMUO'], scope: 'county', kind: 'approve', sla: 24 }],
    to: [{ name: 'AMU approval', roles: ['AMUO', 'HAMU'], scope: 'county', kind: 'approve', sla: 24 }],
  },
];

const key = (s: Step) => JSON.stringify([s.name, [...s.roles].sort(), s.scope, s.kind, s.sla]);
const same = (rows: Step[], want: Step[]) => rows.length === want.length && rows.every((r, i) => key(r) === key(want[i]));

async function stepsOf(knex: Knex, routeId: string): Promise<Step[]> {
  const rows = await knex('workflow.step').where({ route_id: routeId }).orderBy([{ column: 'seq' }, { column: 'name' }])
    .select('name', 'approver_roles as roles', 'scope_rule as scope', 'action_kind as kind', 'sla_hours as sla');
  return rows.map((r) => ({ ...r, sla: Number(r.sla) }));
}

/** Replace the active route with `fix.to` when it is still the untouched seed version of `fix.from`. Returns true when it did. */
async function replaceIfUntouched(knex: Knex, fix: Fix): Promise<boolean> {
  const active = await knex('workflow.route').where({ document_type: fix.documentType, name: fix.routeName, is_active: true }).first();
  if (!active || active.created_by) return false;
  if (!same(await stepsOf(knex, active.id), fix.from)) return false;

  const max = await knex('workflow.route').where({ document_type: fix.documentType, name: fix.routeName }).max({ v: 'version' }).first();
  await knex('workflow.route').where({ id: active.id }).update({ is_active: false, active_to: knex.fn.now() });
  const [route] = await knex('workflow.route')
    .insert({ document_type: fix.documentType, version: Number(max?.v ?? active.version) + 1, name: fix.routeName, conditions: active.conditions ?? {}, created_by: null })
    .returning('id');
  let seq = 0;
  for (const s of fix.to) {
    seq += 1;
    await knex('workflow.step').insert({
      route_id: route.id, seq, name: s.name, action_kind: s.kind, approver_roles: s.roles, scope_rule: s.scope, sla_hours: s.sla,
      can_return: true, can_edit: false, esign_required: true,
    });
  }
  return true;
}

export async function up(knex: Knex): Promise<void> {
  // A fresh database has no routes yet: the reference seed installs the fixed defaults after migrating.
  // One transaction, so a crash can never leave a document type without an active route.
  await knex.transaction(async (trx) => {
    for (const fix of FIXES) await replaceIfUntouched(trx, fix);
  });
}

export async function down(knex: Knex): Promise<void> {
  // Put the old route back only if the fixed one is still active, unedited and has never been used.
  await knex.transaction(async (trx) => {
    for (const fix of FIXES) {
      const active = await trx('workflow.route').where({ document_type: fix.documentType, name: fix.routeName, is_active: true }).first();
      if (!active || active.created_by || !same(await stepsOf(trx, active.id), fix.to)) continue;
      if (await trx('workflow.instance').where({ route_id: active.id }).first('id')) continue;
      const previous = await trx('workflow.route').where({ document_type: fix.documentType, name: fix.routeName }).where('version', '<', active.version).orderBy('version', 'desc').first();
      if (!previous || !same(await stepsOf(trx, previous.id), fix.from)) continue;
      await trx('workflow.step').where({ route_id: active.id }).del();
      await trx('workflow.route').where({ id: active.id }).del();
      await trx('workflow.route').where({ id: previous.id }).update({ is_active: true, active_to: null });
    }
  });
}
