import { beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/modules/iam/passwords.js';
import { registerDocumentType, syncDocumentTypes } from '../src/modules/workflow/registry.js';
import * as engine from '../src/modules/workflow/engine.js';
import { saveRoute } from '../src/modules/workflow/routes.service.js';
import { processSla } from '../src/modules/workflow/engine.js';
import { invalidateUser } from '../src/platform/http.js';
import { ctxFor, db, DEMO, deptId, loginAs, prepare, stepUp, userId } from './helpers.js';

/** A tiny document table standing in for Dev B / Dev C modules. */
let failPost = false;
const posted: string[] = [];

beforeAll(async () => {
  await db.raw(`CREATE TABLE IF NOT EXISTS public.test_doc (id uuid PRIMARY KEY, doc_no text, initiator uuid, dept uuid, receiving uuid, amount numeric, state text DEFAULT 'draft', cls text)`);
  for (const code of ['REG', 'TRF', 'MOV']) {
    registerDocumentType({
      code, name: code, module: 'test', permissionPrefix: code === 'TRF' ? 'assets.transfer' : code === 'MOV' ? 'assets.movement' : 'assets.registration',
      load: async (trx, id) => {
        const d = await trx('public.test_doc').where({ id }).first();
        return { documentNo: d.doc_no, title: `Test ${code}`, initiatorId: d.initiator, departmentId: d.dept, receivingDepartmentId: d.receiving, amount: d.amount, attrs: { assetClass: d.cls }, data: d };
      },
      post: async (trx, doc) => {
        if (failPost) throw new Error('ledger entry refused: period closed');
        posted.push(doc.id);
        await trx('public.test_doc').where({ id: doc.id }).update({ state: 'posted' });
      },
      onState: async (trx, id, state) => { await trx('public.test_doc').where({ id }).update({ state }); },
    });
  }
  await prepare();
});

async function newDoc(type: string, by: string, dept: string, extra: { receiving?: string; amount?: string; cls?: string } = {}) {
  const [d] = await db('public.test_doc').insert({ id: db.raw('gen_random_uuid()'), doc_no: `${type}/T/${Math.random().toString(36).slice(2, 8)}`, initiator: await userId(by), dept: await deptId(dept), receiving: extra.receiving ? await deptId(extra.receiving) : null, amount: extra.amount ?? null, cls: extra.cls ?? null }).returning('*');
  return d as { id: string; doc_no: string };
}
const submit = async (type: string, doc: { id: string }, by: string) => db.transaction(async (t) => engine.submit(t, await ctxFor(by), type, doc.id));
const act = async (id: string, by: string, action: engine.ActionKind, comment?: string, stepUpValid = true) =>
  db.transaction(async (t) => engine.act(t, await ctxFor(by, stepUpValid), id, { action, comment }));
const names = (i: Awaited<ReturnType<typeof engine.getInstance>>) => i.steps.filter((s) => s.status === 'open').flatMap((s) => s.eligible.map((e) => e.name));

describe('registration: DASO → DACO → AMU', () => {
  it('routes to the right approvers, blocks the initiator and wrong department, then posts', async () => {
    const doc = await newDoc('REG', DEMO.dasoHealth, 'HEALTH');
    const inst = await submit('REG', doc, DEMO.dasoHealth);
    expect(inst.state).toBe('in_approval');
    expect(inst.steps.map((s) => s.name)).toEqual(['Departmental approval', 'AMU validation and posting']);
    expect(names(inst)).toEqual(['Dr. Grace Atieno']); // DACO Health only

    await expect(act(inst.id, DEMO.dasoHealth, 'approve')).rejects.toMatchObject({ code: 'SOD_VIOLATION' });
    await expect(act(inst.id, DEMO.dacoWater, 'approve')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(act(inst.id, DEMO.hamu, 'approve')).rejects.toMatchObject({ code: 'FORBIDDEN' }); // step 2 not open yet

    const s1 = await act(inst.id, DEMO.dacoHealth, 'approve', 'Looks complete');
    expect(s1.state).toBe('in_approval');
    expect(names(s1).sort()).toEqual(['Achieng Odhiambo', 'Brian Otieno']);

    // the DACO cannot also take the AMU step even if they held both roles
    await expect(act(inst.id, DEMO.dacoHealth, 'approve')).rejects.toMatchObject({ code: expect.stringMatching(/SOD_VIOLATION|FORBIDDEN/) });

    const done = await act(inst.id, DEMO.amuo, 'approve');
    expect(done.state).toBe('posted');
    expect(posted).toContain(doc.id);
    expect((await db('public.test_doc').where({ id: doc.id }).first()).state).toBe('posted');
    const approve = done.timeline.filter((t) => t.action === 'approve');
    expect(approve).toHaveLength(2);
    expect(approve[0]!.signature).toMatch(/^[0-9a-f]{64}$/);
    expect(done.timeline.map((t) => t.action)).toEqual(['submit', 'approve', 'approve', 'post']);
    const events = await db('audit.audit_event').where({ object_id: doc.id }).orderBy('seq');
    expect(events.map((e) => e.action)).toEqual(expect.arrayContaining(['submit', 'approve', 'post']));
    // posted document cannot be resubmitted
    await expect(submit('REG', doc, DEMO.dasoHealth)).rejects.toMatchObject({ code: 'INVALID_STATE' });
  });

  it('requires step-up (e-signature) to approve', async () => {
    const doc = await newDoc('REG', DEMO.dasoHealth, 'HEALTH');
    const inst = await submit('REG', doc, DEMO.dasoHealth);
    await expect(act(inst.id, DEMO.dacoHealth, 'approve', undefined, false)).rejects.toMatchObject({ code: 'STEP_UP_REQUIRED' });
  });

  it('return sends it back to the initiator and a resubmission starts a fresh cycle (same approvers allowed again)', async () => {
    const doc = await newDoc('REG', DEMO.dasoHealth, 'HEALTH');
    const i1 = await submit('REG', doc, DEMO.dasoHealth);
    await act(i1.id, DEMO.dacoHealth, 'approve');
    await expect(act(i1.id, DEMO.amuo, 'return', '')).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    const returned = await act(i1.id, DEMO.amuo, 'return', 'Invoice missing');
    expect(returned.state).toBe('returned');
    expect((await db('public.test_doc').where({ id: doc.id }).first()).state).toBe('returned');
    const inbox = await db('workflow.pending_step').where({ instance_id: i1.id }).whereNull('completed_at');
    expect(inbox).toHaveLength(0);

    const i2 = await submit('REG', doc, DEMO.dasoHealth);
    expect(i2.id).not.toBe(i1.id);
    expect(names(i2)).toEqual(['Dr. Grace Atieno']);
    const hist = await engine.allInstancesForDocument(db, 'REG', doc.id);
    expect(hist.map((h) => h.state)).toEqual(['returned', 'in_approval']);
  });

  it('reject closes the document with a reason', async () => {
    const doc = await newDoc('REG', DEMO.dasoHealth, 'HEALTH');
    const i = await submit('REG', doc, DEMO.dasoHealth);
    const r = await act(i.id, DEMO.dacoHealth, 'reject', 'Not our asset');
    expect(r.state).toBe('rejected');
    await expect(act(i.id, DEMO.amuo, 'approve')).rejects.toMatchObject({ code: 'INVALID_STATE' });
  });

  it('a failed posting returns the document to the last approver with the error, who can retry', async () => {
    const doc = await newDoc('REG', DEMO.dasoWater, 'WATER');
    const i = await submit('REG', doc, DEMO.dasoWater);
    await act(i.id, DEMO.dacoWater, 'approve');
    failPost = true;
    const r = await act(i.id, DEMO.amuo, 'approve').finally(() => { failPost = false; });
    expect(r.state).toBe('in_approval');
    expect(r.postError).toMatch(/period closed/);
    expect((await db('public.test_doc').where({ id: doc.id }).first()).state).not.toBe('posted');
    expect(r.timeline.at(-1)!.action).toBe('post_failed');
    failPost = false;
    const retry = await act(i.id, DEMO.amuo, 'approve'); // same approver retries
    expect(retry.state).toBe('posted');
  });

  it('recall works before the first approval and is refused after', async () => {
    const doc = await newDoc('REG', DEMO.dasoHealth, 'HEALTH');
    const i = await submit('REG', doc, DEMO.dasoHealth);
    const rec = await db.transaction(async (t) => engine.withdraw(t, await ctxFor(DEMO.dasoHealth), 'REG', doc.id, 'recall', 'typo'));
    expect(rec).toMatchObject({ state: 'returned' });
    const doc2 = await newDoc('REG', DEMO.dasoHealth, 'HEALTH');
    const i2 = await submit('REG', doc2, DEMO.dasoHealth);
    await act(i2.id, DEMO.dacoHealth, 'approve');
    await expect(db.transaction(async (t) => engine.withdraw(t, await ctxFor(DEMO.dasoHealth), 'REG', doc2.id, 'cancel'))).rejects.toMatchObject({ code: 'INVALID_STATE' });
    expect(i.id).toBeTruthy();
  });
});

describe('transfer: release → accept → validate', () => {
  it('the receiving DACO accepts, not the sending DACO', async () => {
    const doc = await newDoc('TRF', DEMO.dasoHealth, 'HEALTH', { receiving: 'WATER' });
    const i = await submit('TRF', doc, DEMO.dasoHealth);
    expect(i.steps.map((s) => s.name)).toEqual(['Sending department release', 'Receiving department acceptance', 'AMU validation']);
    expect(names(i)).toEqual(['Dr. Grace Atieno']);
    const s2 = await act(i.id, DEMO.dacoHealth, 'approve');
    expect(names(s2)).toEqual(['Joyce Akinyi']); // Water DACO
    await expect(act(i.id, DEMO.dacoHealth, 'approve')).rejects.toBeTruthy();
    await act(i.id, DEMO.dacoWater, 'approve');
    const done = await act(i.id, DEMO.hamu, 'approve');
    expect(done.state).toBe('posted');
  });
});

describe('routes are data', () => {
  it('value thresholds add steps and the most specific route wins; versions are frozen on in-flight documents', async () => {
    const doc = await newDoc('MOV', DEMO.dasoHealth, 'HEALTH', { amount: '10.00' });
    const before = await submit('MOV', doc, DEMO.dasoHealth);
    expect(before.routeVersion).toBe(1);
    expect(before.steps).toHaveLength(1);

    const hamu = await ctxFor(DEMO.hamu);
    const seeded = await db('workflow.route').where({ document_type: 'MOV' }).first('name');
    await db.transaction((t) => saveRoute(t, hamu, { documentType: 'MOV', name: seeded.name, steps: [{ name: 'Dept approval', roles: ['DACO'], scope: 'initiator_department' }, { name: 'AMU check', roles: ['AMUO'], scope: 'county', kind: 'validate' }] }));
    await db.transaction((t) => saveRoute(t, hamu, { documentType: 'MOV', name: 'High value movement', conditions: { amount_gte: '1000000' }, steps: [{ name: 'Dept approval', roles: ['DACO'], scope: 'initiator_department' }, { name: 'Finance', roles: ['FACC'], scope: 'county' }, { name: 'HAMU', roles: ['HAMU'], scope: 'county', kind: 'validate' }] }));

    // in-flight stays on v1 with 1 step
    expect((await engine.getInstance(db, before.id)).steps).toHaveLength(1);
    expect((await engine.getInstance(db, before.id)).routeVersion).toBe(1);

    const small = await newDoc('MOV', DEMO.dasoHealth, 'HEALTH', { amount: '500.00' });
    const iSmall = await submit('MOV', small, DEMO.dasoHealth);
    expect(iSmall.routeVersion).toBe(2);
    expect(iSmall.steps.map((s) => s.name)).toEqual(['Dept approval', 'AMU check']);

    const big = await newDoc('MOV', DEMO.dasoHealth, 'HEALTH', { amount: '2500000.00' });
    const iBig = await submit('MOV', big, DEMO.dasoHealth);
    expect(iBig.routeName).toBe('High value movement');
    expect(iBig.steps.map((s) => s.name)).toEqual(['Dept approval', 'Finance', 'HAMU']);
  });

  it('a step with no eligible approver goes to the HAMU exception queue and can be resolved', async () => {
    const [t] = await db('core.org_unit').insert({ kind: 'department', code: 'NOBODY', name: 'Dept without officers', parent_id: (await db('core.org_unit').where({ kind: 'county' }).first('id')).id }).returning('id');
    const [d] = await db('public.test_doc').insert({ id: db.raw('gen_random_uuid()'), doc_no: 'REG/X/1', initiator: await userId(DEMO.dasoHealth), dept: t.id }).returning('*');
    // Water DASO acting for the empty dept is not realistic; use the Health DASO as initiator
    const i = await submit('REG', d, DEMO.dasoHealth);
    expect(i.state).toBe('exception');
    expect((await engine.exceptions(db)).some((e) => e.id === i.id)).toBe(true);
    await expect(db.transaction(async (tr) => engine.resolveException(tr, await ctxFor(DEMO.hamu), i.id, await userId(DEMO.dasoHealth), 'self'))).rejects.toMatchObject({ code: 'SOD_VIOLATION' });
    await db.transaction(async (tr) => engine.resolveException(tr, await ctxFor(DEMO.hamu), i.id, await userId(DEMO.dacoWater), 'Acting DACO appointed'));
    const after = await engine.getInstance(db, i.id);
    expect(after.state).toBe('in_approval');
    expect(names(after)).toEqual(['Joyce Akinyi']);
  });

  it('documents without a route are refused with a clear message', async () => {
    await db('workflow.route').where({ document_type: 'TRF' }).update({ is_active: false });
    const doc = await newDoc('TRF', DEMO.dasoHealth, 'HEALTH', { receiving: 'WATER' });
    await expect(submit('TRF', doc, DEMO.dasoHealth)).rejects.toMatchObject({ code: 'INVALID_STATE' });
    await db('workflow.route').where({ document_type: 'TRF' }).update({ is_active: true });
  });
});

describe('delegation and parallel steps', () => {
  it('an approved delegation lets the delegate approve, shown as "acting for"', async () => {
    const dacoHealthId = await userId(DEMO.dacoHealth);
    const dacoWaterId = await userId(DEMO.dacoWater);
    const [del] = await db('iam.delegations').insert({ from_user_id: dacoHealthId, to_user_id: dacoWaterId, role_code: 'DACO', starts_at: new Date(Date.now() - 3600_000), ends_at: new Date(Date.now() + 86400_000), reason: 'leave', status: 'approved', created_by: dacoHealthId }).returning('id');
    invalidateUser();
    const doc = await newDoc('REG', DEMO.dasoHealth, 'HEALTH');
    const i = await submit('REG', doc, DEMO.dasoHealth);
    expect(names(i)).toEqual(expect.arrayContaining(['Dr. Grace Atieno', 'Joyce Akinyi']));
    const r = await act(i.id, DEMO.dacoWater, 'approve', 'on behalf');
    const a = r.timeline.find((t) => t.action === 'approve')!;
    expect(a.actingForName).toBe('Dr. Grace Atieno');
    await db('iam.delegations').where({ id: del.id }).update({ status: 'revoked' });
    invalidateUser();
  });

  it('parallel steps both have to act before the document advances', async () => {
    const hamu = await ctxFor(DEMO.hamu);
    await db.transaction((t) => saveRoute(t, hamu, { documentType: 'MOV', name: 'Parallel test', conditions: { asset_class: ['PARALLEL'] }, steps: [
      { name: 'Dept A', roles: ['DACO'], scope: 'initiator_department', seq: 1, parallelGroup: 1 },
      { name: 'Dept B', roles: ['DACO'], scope: 'receiving_department', seq: 1, parallelGroup: 1 },
      { name: 'AMU', roles: ['AMUO'], scope: 'county', kind: 'validate', seq: 2 },
    ] }));
    const doc = await newDoc('MOV', DEMO.dasoHealth, 'HEALTH', { cls: 'PARALLEL', receiving: 'WATER' });
    const i = await submit('MOV', doc, DEMO.dasoHealth);
    expect(i.steps.filter((s) => s.status === 'open')).toHaveLength(2);
    const a = await act(i.id, DEMO.dacoHealth, 'approve');
    expect(a.currentSeq).toBe(1);
    expect(a.steps.find((s) => s.name === 'AMU')!.status).toBe('waiting');
    const b = await act(i.id, DEMO.dacoWater, 'approve');
    expect(b.currentSeq).toBe(2);
    expect(b.steps.find((s) => s.name === 'AMU')!.status).toBe('open');
  });
});

describe('SLA, inbox and API', () => {
  it('reminders at 50% and 100%, escalation at 200%, each once', async () => {
    const doc = await newDoc('REG', DEMO.dasoWater, 'WATER');
    const i = await submit('REG', doc, DEMO.dasoWater);
    const before = await db('notifications.notification').where({ event_type: 'approval_reminder' }).count({ n: '*' }).first();
    await db('workflow.pending_step').where({ instance_id: i.id }).update({ opened_at: new Date(Date.now() - 20 * 86400_000) }); // way overdue
    const r1 = await processSla(db);
    expect(r1.reminded).toBeGreaterThanOrEqual(2);
    expect(r1.escalated).toBeGreaterThanOrEqual(1);
    const r2 = await processSla(db);
    expect(r2.escalated).toBe(0);
    const after = await db('notifications.notification').where({ event_type: 'approval_reminder' }).count({ n: '*' }).first();
    expect(Number(after!.n)).toBeGreaterThan(Number(before!.n));
    expect(await db('notifications.notification').where({ event_type: 'approval_escalated' }).first()).toBeTruthy();
  });

  it('shows the item in the eligible approver\'s inbox and lets them act over HTTP', async () => {
    const doc = await newDoc('REG', DEMO.dasoHealth, 'HEALTH');
    const i = await submit('REG', doc, DEMO.dasoHealth);
    const daco = await loginAs(DEMO.dacoHealth);
    const inbox = await daco.get('/api/v1/workflow/inbox');
    expect(inbox.status).toBe(200);
    expect(inbox.body.data.some((r: { instance_id: string }) => r.instance_id === i.id)).toBe(true);
    const noStep = await daco.post(`/api/v1/workflow/instances/${i.id}/act`).send({ action: 'approve' });
    expect(noStep.status).toBe(401);
    expect(noStep.body.code).toBe('STEP_UP_REQUIRED');
    await stepUp(daco);
    const ok = await daco.post(`/api/v1/workflow/instances/${i.id}/act`).send({ action: 'approve', comment: 'ok' });
    expect(ok.status).toBe(200);
    expect(ok.body.steps[0].status).toBe('done');
    // another department's DACO does not see it
    const other = await loginAs(DEMO.dacoWater);
    const oi = await other.get('/api/v1/workflow/inbox');
    expect(oi.body.data.some((r: { instance_id: string }) => r.instance_id === i.id)).toBe(false);
    expect((await other.get(`/api/v1/workflow/instances/${i.id}`)).status).toBe(403);
  });

  it('idempotency key makes a retried approval post once', async () => {
    const doc = await newDoc('REG', DEMO.dasoHealth, 'HEALTH');
    const i = await submit('REG', doc, DEMO.dasoHealth);
    const daco = await loginAs(DEMO.dacoHealth);
    await stepUp(daco);
    const r1 = await daco.post(`/api/v1/workflow/instances/${i.id}/act`).set('Idempotency-Key', 'key-123456').send({ action: 'approve' });
    const r2 = await daco.post(`/api/v1/workflow/instances/${i.id}/act`).set('Idempotency-Key', 'key-123456').send({ action: 'approve' });
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r2.headers['idempotent-replay']).toBe('true');
    const approvals = await db('workflow.action').where({ instance_id: i.id, action: 'approve' });
    expect(approvals).toHaveLength(1);
    const clash = await daco.post(`/api/v1/workflow/instances/${i.id}/act`).set('Idempotency-Key', 'key-123456').send({ action: 'reject', comment: 'x' });
    expect(clash.status).toBe(422);
  });
});

it('document types stay synced', async () => {
  await syncDocumentTypes(db);
  expect((await db('workflow.document_type').where({ code: 'REG' }).first()).module).toBe('test');
  expect(await hashPassword('x')).toBeTruthy();
});

describe('whole-process wording', () => {
  it('every transaction says who starts it, what the starter does and what the outcome is', async () => {
    const types = await db('workflow.document_type').whereNotNull('group_label');
    expect(types.length).toBeGreaterThan(35);
    for (const t of types) {
      expect(t.name, t.code).toBeTruthy();
      expect(t.description, t.code).toBeTruthy();
      expect(t.start_text, t.code).toBeTruthy();
      expect(t.outcome_text, t.code).toBeTruthy();
      expect(t.started_by_system || t.initiator_roles.length > 0, t.code).toBe(true);
    }
    const reg = types.find((t) => t.code === 'REG');
    expect(reg.name).toBe('Register a new asset');
    expect(reg.initiator_roles).toEqual(expect.arrayContaining(['DASO', 'PROC']));
    expect(types.find((t) => t.code === 'DEP').started_by_system).toBe(true);
    expect(types.find((t) => t.code === 'RTE').initiator_roles).toEqual(['VAL']);
    const a = await loginAs(DEMO.dasoHealth);
    expect((await a.get('/api/v1/workflow/document-types')).body.find((t: { code: string }) => t.code === 'REG').start_text).toMatch(/invoice/);
  });
});
