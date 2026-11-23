import { beforeAll, describe, expect, it } from 'vitest';
import { registerDocumentType } from '../src/modules/workflow/registry.js';
import * as engine from '../src/modules/workflow/engine.js';
import { saveRoute } from '../src/modules/workflow/routes.service.js';
import { dayOf } from '../src/utils/conventions.js';
import { ctxFor, db, DEMO, deptId, prepare, userId } from './helpers.js';

/** The approval screen shows what is being approved, and the real number replaces the DRAFT label once posted. */
const CODE = 'TEST_DESCRIBE'; // its own code: the real GRN handler and the shared document_type rows stay untouched
let breakDescribe = false;

beforeAll(async () => {
  await db.raw(`CREATE TABLE IF NOT EXISTS public.test_doc_describe (id uuid PRIMARY KEY, doc_no text, initiator uuid, dept uuid, state text DEFAULT 'draft')`);
  registerDocumentType({
    code: CODE, name: 'Test describe', module: 'test', permissionPrefix: 'inventory.grn',
    load: async (trx, id) => {
      const d = await trx('public.test_doc_describe').where({ id }).first();
      return { documentNo: d.doc_no ?? 'GRN-DRAFT', title: 'Test GRN', initiatorId: d.initiator, departmentId: d.dept, amount: '1000' };
    },
    describe: async (trx, id) => {
      if (breakDescribe) await trx.raw('SELECT no_such_column FROM public.test_doc_describe'); // a real database error
      const d = await trx('public.test_doc_describe').where({ id }).first();
      return d ? { documentNo: d.doc_no ?? undefined, details: [{ label: 'Store', value: 'Health store' }], lines: { columns: ['Item', 'Quantity'], rows: [['Laptop', '10']] } } : null;
    },
    post: async (trx, doc) => { await trx('public.test_doc_describe').where({ id: doc.id }).update({ doc_no: 'GRN/HEALTH/2026-27/000001', state: 'posted' }); },
    onState: async (trx, id, state) => { await trx('public.test_doc_describe').where({ id }).update({ state }); },
  });
  await prepare();
  await db.transaction((t) => saveRoute(t, null, { documentType: CODE, name: 'Test describe route', steps: [{ name: 'Inspection', roles: ['DACO'], scope: 'initiator_department' }] }));
});

const newDoc = async () => (await db('public.test_doc_describe').insert({ id: db.raw('gen_random_uuid()'), initiator: await userId(DEMO.msk), dept: await deptId('HEALTH') }).returning('*'))[0] as { id: string };
const submit = async (docId: string) => db.transaction(async (t) => engine.submit(t, await ctxFor(DEMO.msk), CODE, docId));
const approve = async (instId: string) => db.transaction(async (t) => engine.act(t, await ctxFor(DEMO.dacoHealth), instId, { action: 'approve' }));

describe('approval detail and document number', () => {
  it('shows the document summary on the detail view, and the real number after posting', async () => {
    const sub = await submit((await newDoc()).id);
    expect(sub.documentNo).toBe('GRN-DRAFT');
    expect(sub.document).toBeNull(); // action results do not pay for the summary

    const detail = await engine.getInstance(db, sub.id, { withDocument: true });
    expect(detail.document?.details).toEqual([{ label: 'Store', value: 'Health store' }]);
    expect(detail.document?.lines?.rows).toEqual([['Laptop', '10']]);
    expect(detail.documentTypeName).toBe('Test describe');

    const done = await approve(sub.id);
    expect(done.state).toBe('posted');
    expect(done.documentNo).toBe('GRN/HEALTH/2026-27/000001');
    expect((await db('workflow.instance').where({ id: sub.id }).first()).document_no).toBe('GRN/HEALTH/2026-27/000001');
  });

  it('a failing describe() never aborts the approval or the detail view', async () => {
    const sub = await submit((await newDoc()).id);
    breakDescribe = true;
    try {
      const detail = await engine.getInstance(db, sub.id, { withDocument: true });
      expect(detail.document).toBeNull(); // dropped, not thrown
      const done = await approve(sub.id); // the final approval and posting still go through
      expect(done.state).toBe('posted');
    } finally { breakDescribe = false; }
  });
});

describe('dayOf', () => {
  it('shows the stored calendar day whatever the server timezone (node-pg parses DATE as local midnight)', () => {
    expect(dayOf(new Date(2026, 10, 23))).toBe('2026-11-23'); // local midnight, as node-pg returns it
    expect(dayOf('2026-11-23')).toBe('2026-11-23');
    expect(dayOf(null)).toBe('—');
  });
});
