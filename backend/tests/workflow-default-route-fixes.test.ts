import { describe, it, expect, beforeAll } from 'vitest';
import { db, deptId, loginAs, DEMO, prepare, ctxFor, userId } from './helpers.js';
import { postRegistration } from '../src/modules/assets/assets.service.js';
import { registerAssetHandlers } from '../src/modules/assets/handlers.js';
import { FIXES, up, down } from '../src/modules/workflow/migrations/20261231_1100_workflow_default_route_fixes.js';

type Fix = (typeof FIXES)[number];
const own = FIXES.find((f) => f.documentType === 'OWN')!;

const active = (f: Fix) => db('workflow.route').where({ document_type: f.documentType, name: f.routeName, is_active: true }).first();
const stepsOf = async (routeId: string) =>
  (await db('workflow.step').where({ route_id: routeId }).orderBy('seq').select('name', 'approver_roles', 'scope_rule', 'action_kind'))
    .map((s) => [s.name, s.approver_roles.join(','), s.scope_rule, s.action_kind].join(' | '));
const expected = (steps: Fix['to']) => steps.map((s) => [s.name, s.roles.join(','), s.scope, s.kind].join(' | '));

/** Put the route back the way an older database has it: the shipped `from` steps as the active seed version. */
async function rewind(f: Fix, createdBy: string | null = null) {
  const cur = await active(f);
  await db('workflow.route').where({ id: cur.id }).update({ is_active: false, active_to: db.fn.now() });
  const [r] = await db('workflow.route').insert({ document_type: f.documentType, name: f.routeName, version: cur.version + 1, conditions: {}, created_by: createdBy }).returning('*');
  let seq = 0;
  for (const s of f.from) await db('workflow.step').insert({ route_id: r.id, seq: ++seq, name: s.name, approver_roles: s.roles, scope_rule: s.scope, action_kind: s.kind, sla_hours: s.sla });
  return r;
}

describe('migration: fix default approval routes on existing databases', () => {
  beforeAll(async () => { registerAssetHandlers(); await prepare(); });

  it('replaces every untouched seed route with a new version of the fixed steps', async () => {
    const old = new Map<string, { id: string; version: number }>();
    for (const f of FIXES) old.set(f.documentType, await rewind(f));
    await up(db);
    for (const f of FIXES) {
      const now = await active(f);
      expect(now.version, f.documentType).toBe(old.get(f.documentType)!.version + 1);
      expect(await stepsOf(now.id), f.documentType).toEqual(expected(f.to));
      // the old version stays, inactive, so documents already in approval keep their route
      expect((await db('workflow.route').where({ id: old.get(f.documentType)!.id }).first()).is_active).toBe(false);
    }
  });

  it('does nothing on a database that already has the fixed routes', async () => {
    const before = await active(own);
    await up(db);
    expect((await active(own)).id).toBe(before.id);
  });

  it('leaves a route the County edited on the Workflows screen', async () => {
    const edited = await rewind(own, await userId(DEMO.hamu));
    await up(db);
    expect((await active(own)).id).toBe(edited.id);
    // clean up: back to the fixed route
    await db('workflow.route').where({ id: edited.id }).update({ created_by: null });
    await up(db);
  });

  it('leaves an unauthored route whose steps are not the shipped ones', async () => {
    const r = await rewind(own);
    await db('workflow.step').where({ route_id: r.id, seq: 1 }).update({ sla_hours: 24 });
    await up(db);
    expect((await active(own)).id).toBe(r.id);
    await db('workflow.step').where({ route_id: r.id, seq: 1 }).update({ sla_hours: 72 });
    await up(db);
  });

  it('down restores the old route only while the fixed one is unused', async () => {
    const r = await rewind(own);
    await up(db);
    const fixed = await active(own);
    await down(db);
    expect((await active(own)).id).toBe(r.id);
    expect(await db('workflow.route').where({ id: fixed.id }).first()).toBeUndefined();
    await up(db);
  });

  it('after the fix, an owner change goes to the department accounting officer instead of the exception queue', async () => {
    await rewind(own); // an older database: OWN still goes to FACC first, who can never approve it
    await up(db);
    const healthId = await deptId('HEALTH');
    const ctx = await ctxFor(DEMO.amuo);
    const [reg] = await db('assets.registration').insert({ doc_type: 'REG', state: 'approved', owner_unit_id: healthId, class_code: 'OFF', description: 'Owner change route test printer', acquisition_cost: '50000.00', created_by: ctx.user.id }).returning('*');
    const assetId = await db.transaction((trx) => postRegistration(trx, reg, ctx));

    const daso = await loginAs(DEMO.dasoHealth);
    const created = await daso.post('/api/v1/assets/owner-changes').send({ assetId, toUnitId: await deptId('WATER'), reason: 'Printer moves to the Water billing office' });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const sub = await daso.post(`/api/v1/workflow/documents/OWN/${created.body.id}/submit`).send({});
    expect(sub.status, JSON.stringify(sub.body)).toBeLessThan(300);
    expect(sub.body.state).toBe('in_approval');
    const open = sub.body.steps.find((s: { status: string }) => s.status === 'open');
    expect(open.name).toBe('Current owner release');
    expect(open.eligible.map((e: { id: string }) => e.id)).toEqual([await userId(DEMO.dacoHealth)]);
  });
});
