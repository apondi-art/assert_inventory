import { beforeAll, describe, expect, it } from 'vitest';
import { registerDocumentType } from '../src/modules/workflow/registry.js';
import * as engine from '../src/modules/workflow/engine.js';
import { ctxFor, db, DEMO, deptId, prepare, userId } from './helpers.js';

/** Inventory approver routes: main-store receipts, department receipts and store-scoped requisition review. */
beforeAll(async () => {
  await db.raw(`CREATE TABLE IF NOT EXISTS public.test_doc_scopes (id uuid PRIMARY KEY, doc_no text, initiator uuid, dept uuid, receiving uuid, amount numeric, state text DEFAULT 'draft', cls text)`);
  for (const [code, prefix] of [['GRN', 'inventory.grn'], ['REQ', 'inventory.requisition']] as const) {
    registerDocumentType({
      code, name: code, module: 'test', permissionPrefix: prefix,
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

  it('the department route is still chosen when a department is present, even though a no-department route exists', async () => {
    const water = await submit('GRN', await newDoc('GRN', DEMO.msk, 'WATER'), DEMO.msk);
    expect(water.steps.find((s) => s.status === 'open')?.name).toBe('Inspection and acceptance');
    expect(open(water)).toEqual([await fullName(DEMO.dacoWater)]);
  });

  it('a requisition is reviewed by the storekeeper even though that role is scoped to a store', async () => {
    const inst = await submit('REQ', await newDoc('REQ', DEMO.dasoHealth, 'HEALTH'), DEMO.dasoHealth);
    expect(inst.state).toBe('in_approval');
    expect(open(inst)).toEqual([await fullName(DEMO.msk)]);
  });
});
