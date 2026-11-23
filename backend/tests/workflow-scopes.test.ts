import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { registerDocumentType } from '../src/modules/workflow/registry.js';
import * as engine from '../src/modules/workflow/engine.js';
import { ctxFor, db, DEMO, deptId, prepare, userId } from './helpers.js';
import type { StepRow } from '../src/modules/workflow/engine.js';

/** Inventory approver routes: main-store receipts, department receipts and store-scoped requisition review. */
beforeAll(async () => {
  await db.raw(`CREATE TABLE IF NOT EXISTS public.test_doc_scopes (id uuid PRIMARY KEY, doc_no text, initiator uuid, dept uuid, receiving uuid, amount numeric, state text DEFAULT 'draft', cls text)`);
  for (const [code, prefix] of [['GRN', 'inventory.grn'], ['REQ', 'inventory.requisition']] as const) {
    registerDocumentType({
      code, name: code, module: 'inventory', permissionPrefix: prefix,
      load: async (trx, id) => {
        const d = await trx('public.test_doc_scopes').where({ id }).first();
        return { documentNo: d.doc_no, title: `Test ${code}`, initiatorId: d.initiator, departmentId: d.dept, receivingDepartmentId: d.receiving, amount: d.amount };
      },
      post: async (trx, doc) => { await trx('public.test_doc_scopes').where({ id: doc.id }).update({ state: 'posted' }); },
      onState: async (trx, id, state) => { await trx('public.test_doc_scopes').where({ id }).update({ state }); },
    });
  }
  await prepare();
});

async function newDoc(type: string, by: string, dept: string | null) {
  const [d] = await db('public.test_doc_scopes').insert({
    id: db.raw('gen_random_uuid()'), doc_no: `${type}/T/${Math.random().toString(36).slice(2, 8)}`,
    initiator: await userId(by), dept: dept ? await deptId(dept) : null, state: 'draft',
  }).returning('*');
  return d as { id: string };
}
const submit = async (type: string, doc: { id: string }, by: string) => db.transaction(async (t) => engine.submit(t, await ctxFor(by), type, doc.id));
const fullName = async (email: string) => (await db('iam.users').where({ email }).first('full_name')).full_name as string;
const open = (i: Awaited<ReturnType<typeof engine.getInstance>>) => i.steps.filter((s) => s.status === 'open').flatMap((s) => s.eligible.map((e) => e.name));

describe('inventory approver routes', () => {
  it('a goods receipt into a department store goes to that department\'s Accounting Officer', async () => {
    const inst = await submit('GRN', await newDoc('GRN', DEMO.msk, 'HEALTH'), DEMO.msk);
    expect(inst.state).toBe('in_approval');
    expect(open(inst)).toEqual([await fullName(DEMO.dacoHealth)]); // Health only, not Water
  });

  it('a goods receipt into the Main County Store (no department) goes to Procurement, not the exception queue', async () => {
    const inst = await submit('GRN', await newDoc('GRN', DEMO.msk, null), DEMO.msk);
    expect(inst.state).toBe('in_approval');
    expect(open(inst)).toEqual([await fullName(DEMO.proc)]);
  });

  it('a department receipt uses the department route (not the main-store one) and reaches only that department\'s officer', async () => {
    const water = await submit('GRN', await newDoc('GRN', DEMO.msk, 'WATER'), DEMO.msk);
    expect(water.routeName).toBe('Receive goods into a store — default');
    expect(open(water)).toEqual([await fullName(DEMO.dacoWater)]);
    expect(open(water)).not.toContain(await fullName(DEMO.dacoHealth));
  });

  it('a requisition is reviewed by the storekeeper even though that role is scoped to a store', async () => {
    const inst = await submit('REQ', await newDoc('REQ', DEMO.dasoHealth, 'HEALTH'), DEMO.dasoHealth);
    expect(inst.state).toBe('in_approval');
    expect(open(inst)).toEqual([await fullName(DEMO.msk)]);
  });

  it('role_only waives the scope of a role holder, but never of a direct grant', async () => {
    const step = { id: randomUUID(), route_id: randomUUID(), seq: 1, name: 'Statutory', action_kind: 'statutory_approve', approver_roles: [], scope_rule: 'role_only', named_user_id: null, parallel_group: null, sla_hours: 48, can_return: true, can_edit: false, esign_required: true } as StepRow;
    const inst = { id: randomUUID(), department_id: await deptId('HEALTH'), receiving_department_id: null, initiator_id: await userId(DEMO.dasoHealth), document_type: 'DSP', document_id: randomUUID() };
    const val = await userId(DEMO.val);
    const grant = async (dept: string) => {
      await db('iam.user_permission_grants').where({ user_id: val }).del();
      await db('iam.user_permission_grants').insert({ user_id: val, permission_key: 'assets.disposal.statutory_approve', scope_type: 'department', scope_ids: [await deptId(dept)], legal_basis: 'test', granted_by: val });
    };
    await grant('WATER'); // scoped to an unrelated department
    expect(await engine.resolveApprovers(db, step, inst)).not.toContain(val);
    await grant('HEALTH'); // scoped to the document's department
    expect(await engine.resolveApprovers(db, step, inst)).toContain(val);
    await db('iam.user_permission_grants').where({ user_id: val }).del();
  });

  it('two routes that tie are always resolved the same way (newest version, then id)', async () => {
    const snap = { documentNo: 'X', title: 'x', initiatorId: await userId(DEMO.msk), departmentId: null };
    const first = await engine.selectRoute(db, 'GRN', snap);
    for (let n = 0; n < 5; n++) expect((await engine.selectRoute(db, 'GRN', snap)).id).toBe(first.id);
  });
});
