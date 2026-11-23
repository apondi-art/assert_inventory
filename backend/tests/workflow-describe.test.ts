import { beforeAll, describe, expect, it } from 'vitest';
import { registerDocumentType } from '../src/modules/workflow/registry.js';
import * as engine from '../src/modules/workflow/engine.js';
import { ctxFor, db, DEMO, deptId, prepare, userId } from './helpers.js';

/** The approval screen shows what is being approved, and the real number replaces the DRAFT label once posted. */
beforeAll(async () => {
  await db.raw(`CREATE TABLE IF NOT EXISTS public.test_doc_describe (id uuid PRIMARY KEY, doc_no text, initiator uuid, dept uuid, state text DEFAULT 'draft')`);
  registerDocumentType({
    code: 'GRN', name: 'GRN', module: 'test', permissionPrefix: 'inventory.grn',
    load: async (trx, id) => {
      const d = await trx('public.test_doc_describe').where({ id }).first();
      return { documentNo: d.doc_no ?? 'GRN-DRAFT', title: 'Test GRN', initiatorId: d.initiator, departmentId: d.dept, amount: '1000' };
    },
    describe: async (trx, id) => {
      const d = await trx('public.test_doc_describe').where({ id }).first();
      return d ? { documentNo: d.doc_no ?? undefined, details: [{ label: 'Store', value: 'Health store' }], lines: { columns: ['Item', 'Quantity'], rows: [['Laptop', '10']] } } : null;
    },
    post: async (trx, doc) => { await trx('public.test_doc_describe').where({ id: doc.id }).update({ doc_no: 'GRN/HEALTH/2026-27/000001', state: 'posted' }); },
    onState: async (trx, id, state) => { await trx('public.test_doc_describe').where({ id }).update({ state }); },
  });
  await prepare();
});

describe('approval detail and document number', () => {
  it('shows the document summary while pending, and the real number after posting', async () => {
    const [d] = await db('public.test_doc_describe').insert({ id: db.raw('gen_random_uuid()'), initiator: await userId(DEMO.msk), dept: await deptId('HEALTH') }).returning('*');
    const sub = await db.transaction(async (t) => engine.submit(t, await ctxFor(DEMO.msk), 'GRN', d.id));
    expect(sub.documentNo).toBe('GRN-DRAFT');
    expect(sub.document?.details).toEqual([{ label: 'Store', value: 'Health store' }]);
    expect(sub.document?.lines?.rows).toEqual([['Laptop', '10']]);

    const done = await db.transaction(async (t) => engine.act(t, await ctxFor(DEMO.dacoHealth), sub.id, { action: 'approve' }));
    expect(done.state).toBe('posted');
    expect(done.documentNo).toBe('GRN/HEALTH/2026-27/000001');
    const row = await db('workflow.instance').where({ id: sub.id }).first();
    expect(row.document_no).toBe('GRN/HEALTH/2026-27/000001'); // stored, so inbox and history show it too
  });

  it('names the document type in plain words', async () => {
    const inst = await db('workflow.instance').where({ document_type: 'GRN' }).first('id');
    expect((await engine.getInstance(db, inst.id)).documentTypeName).toBeTruthy();
  });
});
