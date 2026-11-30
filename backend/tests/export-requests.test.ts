import { beforeAll, describe, expect, it } from 'vitest';
import { runJobNow } from '../src/platform/jobs.js';
import { registerPlatformJobs } from '../src/modules/jobs.js';
import { registerPlatformDatasets } from '../src/modules/reporting/platform-datasets.js';
import { registerReportingHandlers } from '../src/modules/reporting/export-requests.handlers.js';
import { syncDocumentTypes } from '../src/modules/workflow/registry.js';
import { audit } from '../src/modules/audit/audit.service.js';
import { invalidateUser } from '../src/platform/http.js';
import { ctxFor, db, DEMO, deptId, loginAs, prepare, stepUp, userId, type Agent } from './helpers.js';

beforeAll(async () => {
  registerPlatformDatasets();
  registerPlatformJobs();
  registerReportingHandlers();
  await prepare();
  await syncDocumentTypes(db);
  // something for a departmental officer to list
  const daso = await ctxFor(DEMO.dasoHealth);
  await audit(db, daso, { action: 'create', objectType: 'download_test', objectId: 'seed', departmentId: await deptId('HEALTH'), reason: MARK });
});

const api = '/api/v1/reporting';
let n = 0;
const key = () => `exp-test-${++n}`;
const MARK = 'seeded for download tests';
/** A list the departmental officers may open. */
const listQuery = { dataset: 'audit', columns: ['user', 'action', 'reason'] };

const request = (a: Agent, body: Record<string, unknown> = {}) =>
  a.post(`${api}/export-requests`).set('Idempotency-Key', key()).send({ query: listQuery, format: 'csv', purpose: 'Quarterly review', ...body });
const get = (a: Agent, id: string) => a.get(`${api}/export-requests/${id}`);
const download = (a: Agent, id: string) => a.get(`${api}/export-requests/${id}/download`).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (d) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); });
const act = (a: Agent, instanceId: string, action: string, comment?: string) => a.post(`/api/v1/workflow/instances/${instanceId}/act`).set('Idempotency-Key', key()).send({ action, comment });

describe('a download has to be requested and approved', () => {
  it('no longer hands out files directly', async () => {
    const r = await (await loginAs(DEMO.hamu)).post(`${api}/exports`).send({ query: listQuery, format: 'csv' });
    expect(r.status).toBe(404);
  });

  it('previews the rows and says who must approve, without creating anything', async () => {
    const before = await db('reporting.export_log').count({ n: '*' }).first();
    const r = await (await loginAs(DEMO.dasoHealth)).post(`${api}/export-requests/preview`).send({ query: listQuery, format: 'xlsx' });
    expect(r.status).toBe(200);
    expect(r.body.shown).toBeGreaterThan(0);
    expect(r.body.shown).toBeLessThanOrEqual(50);
    expect(r.body.total).toBe(r.body.shown);
    expect(r.body.released).toBeNull();
    expect(r.body.approval[0].roles.join(' ')).toMatch(/Accounting Officer/);
    expect(await db('reporting.export_log').count({ n: '*' }).first()).toEqual(before);
  });

  it('shows the file in the chosen format before it is requested, marked as a preview', async () => {
    const daco = await loginAs(DEMO.dacoHealth);
    const count = async () => [await db('reporting.export_log').count({ n: '*' }).first(), await db('reporting.export_request').count({ n: '*' }).first()];
    const series = async () => db('core.number_series').where({ key: 'REPORT' }).sum({ n: 'next_value' }).first().catch(() => null);
    const [before, numbered] = [await count(), await series()];
    const file = (format: string, query: Record<string, unknown> = { dataset: 'users', columns: ['full_name', 'email'] }) => daco.post(`${api}/export-requests/preview`).send({ query, format });

    const csv = await file('csv');
    expect(csv.status, JSON.stringify(csv.body)).toBe(200);
    expect(csv.body.file.text.split('\r\n')[0].replace('\uFEFF', '')).toBe('Name,Email');
    expect(csv.body.file.text).toContain(DEMO.dasoHealth);
    expect(csv.body.file.text).not.toContain(DEMO.dasoWater); // the same scope as the report
    expect(csv.body.total).toBe(csv.body.shown);

    const xlsx = await file('xlsx');
    expect(xlsx.body.file.sheets.map((x: { name: string }) => x.name)).toEqual(['Users', 'Export details']);
    expect(xlsx.body.file.sheets[0].rows[0]).toEqual(['Name', 'Email']);
    expect(JSON.stringify(xlsx.body.file.sheets[1].rows)).toContain('PREVIEW');

    const pdf = await file('pdf');
    expect(Buffer.from(pdf.body.file.pdf, 'base64').subarray(0, 5).toString()).toBe('%PDF-');

    // asking to see it creates no file, request, log entry or reference number
    expect(await count()).toEqual(before);
    expect(await series()).toEqual(numbered);

    const many = await (await loginAs(DEMO.hamu)).post(`${api}/export-requests/preview`).send({ query: { dataset: 'audit', columns: ['action'] }, format: 'csv' });
    expect(many.body.file.text.trim().split('\r\n').length).toBeLessThanOrEqual(51);
    expect((await (await loginAs(DEMO.dasoHealth)).post(`${api}/export-requests/preview`).send({ query: { dataset: 'users' }, format: 'csv' })).status).toBe(403);
  });

  it('lets the person choose portrait or landscape for a PDF, in the preview and the file', async () => {
    const daco = await loginAs(DEMO.dacoHealth);
    /** [width, height] of the first page, in points. */
    const page = (pdf: Buffer) => /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf.toString('latin1'))!.slice(1).map(Number) as [number, number];
    const query = { dataset: 'users', columns: ['full_name', 'email'] };
    const look = async (orientation?: string) => page(Buffer.from((await daco.post(`${api}/export-requests/preview`).send({ query, format: 'pdf', orientation })).body.file.pdf, 'base64'));
    const [w, h] = await look('landscape');
    expect(w).toBeGreaterThan(h);
    const [pw, ph] = await look('portrait');
    expect(ph).toBeGreaterThan(pw);
    expect((await look())[1]).toBeGreaterThan((await look())[0]); // two columns: portrait unless asked

    const made = await request(daco, { query, format: 'pdf', orientation: 'landscape' });
    expect(made.body, JSON.stringify(made.body)).toMatchObject({ orientation: 'landscape' });
    const detail = await daco.get(`/api/v1/workflow/instances/${made.body.instanceId}`);
    expect(detail.body.document.details).toContainEqual({ label: 'Format', value: 'PDF, landscape' });
    await act(await loginAs(DEMO.hamu), made.body.instanceId, 'approve');
    const [fw, fh] = page((await download(daco, made.body.id)).body as Buffer);
    expect(fw).toBeGreaterThan(fh);
    expect((await request(daco, { query, format: 'pdf', orientation: 'sideways' })).status).toBe(400);
  });

  it('needs a purpose', async () => {
    expect((await request(await loginAs(DEMO.dasoHealth), { purpose: ' ' })).status).toBe(400);
  });

  it('cannot be downloaded until someone else approves it', async () => {
    const daso = await loginAs(DEMO.dasoHealth);
    const made = await request(daso);
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    expect(made.body).toMatchObject({ status: 'in_approval', datasetLabel: 'Audit trail', purpose: 'Quarterly review' });
    expect(made.body.requestNo).toMatch(/^RPT-/);
    expect((await download(daso, made.body.id)).status).toBe(409);

    const daco = await loginAs(DEMO.dacoHealth);
    const detail = await daco.get(`/api/v1/workflow/instances/${made.body.instanceId}`);
    expect(detail.body.document.details.map((d: { label: string }) => d.label)).toEqual(expect.arrayContaining(['Report', 'Records', 'Format', 'Purpose']));
    expect(detail.body.document.lines).toBeNull(); // approvers see what is asked for, never the records

    const ok = await act(daco, made.body.instanceId, 'approve');
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    const ready = (await get(daso, made.body.id)).body;
    expect(ready.status).toBe('ready');
    // told once that the file is ready, never that something was "posted"
    const told = await db('notifications.notification').where({ user_id: (await db('iam.users').where({ email: DEMO.dasoHealth }).first('id')).id });
    expect(told.map((t) => t.event_type)).toContain('export_ready');
    expect(told.map((t) => t.event_type)).not.toContain('approval_posted');
    expect(new Date(ready.expiresAt).getTime()).toBeGreaterThan(Date.now() + 23 * 3600_000);

    const file = await download(daso, made.body.id);
    expect(file.status).toBe(200);
    expect((file.body as Buffer).toString('utf8')).toContain(MARK);
    // only the person who asked gets the file, even if others can see everything
    expect((await download(await loginAs(DEMO.hamu), made.body.id)).status).toBe(404);
    expect((await db('audit.audit_event').where({ action: 'export', object_type: 'export_request', object_id: made.body.id })).length).toBe(1);

    await db('reporting.export_request').where({ id: made.body.id }).update({ expires_at: new Date(Date.now() - 1000) });
    expect((await download(daso, made.body.id)).status).toBe(410);
    expect((await get(daso, made.body.id)).body.status).toBe('expired');
  });

  it('never lets the requester approve their own request', async () => {
    const hamu = await loginAs(DEMO.hamu);
    const made = await request(hamu);
    expect(made.body.status).toBe('in_approval');
    expect((await act(hamu, made.body.instanceId, 'approve')).status).toBe(403);
    expect((await act(await loginAs(DEMO.amuo), made.body.instanceId, 'approve')).status).toBe(200);
    expect((await get(hamu, made.body.id)).body.status).toBe('ready');
  });

  it('records a rejection with its reason, and lets the requester withdraw', async () => {
    const daso = await loginAs(DEMO.dasoHealth);
    const a = await request(daso);
    await act(await loginAs(DEMO.dacoHealth), a.body.instanceId, 'reject', 'Not needed for this review');
    expect((await get(daso, a.body.id)).body).toMatchObject({ status: 'rejected', decisionNote: 'Not needed for this review' });
    expect((await download(daso, a.body.id)).status).toBe(409);

    const b = await request(daso);
    const w = await daso.post(`/api/v1/workflow/documents/EXP/${b.body.id}/withdraw`).send({ kind: 'cancel' });
    expect(w.status, JSON.stringify(w.body)).toBe(200);
    expect((await get(daso, b.body.id)).body.status).toBe('cancelled');
    const mine = (await daso.get(`${api}/export-requests`)).body;
    expect(mine.map((m: { id: string }) => m.id)).toEqual(expect.arrayContaining([a.body.id, b.body.id]));
    expect((await (await loginAs(DEMO.dasoWater)).get(`${api}/export-requests`)).body).toEqual([]);
  });

  it('still applies export permission and report scope', async () => {
    expect((await request(await loginAs(DEMO.df))).status).toBe(403);
    expect((await request(await loginAs(DEMO.dasoHealth), { query: { dataset: 'users' } })).status).toBe(403);
  });
});

describe('large downloads', () => {
  it('are prepared by the job queue, then sent for approval like any other', async () => {
    const daso = await loginAs(DEMO.dasoHealth);
    const userId = (await db('iam.users').where({ email: DEMO.dasoHealth }).first('id')).id;
    const [row] = await db('reporting.export_request').insert({
      user_id: userId, department_id: await deptId('HEALTH'), dataset: 'users', query: JSON.stringify({ ...listQuery, filters: [], page: 1 }), format: 'csv', purpose: 'Large one', row_count: 6000,
    }).returning('id');
    await runJobNow('reporting.export', { requestId: row.id });
    expect((await get(daso, row.id)).body).toMatchObject({ status: 'in_approval', waitingOn: 'Approval of the download' });
  });
});

describe('download rules: exceptions the Head of AMU carves out', () => {
  const rule = { name: 'Officers, audit lists', reason: 'Routine monthly list', roles: ['DASO'], datasets: ['audit'], formats: ['csv'], maxRows: 1000 };

  it('only the Head of AMU manages them, after confirming identity', async () => {
    const amuo = await loginAs(DEMO.amuo);
    await stepUp(amuo);
    expect((await amuo.post(`${api}/download-rules`).send(rule)).status).toBe(403);
    const hamu = await loginAs(DEMO.hamu);
    expect((await hamu.post(`${api}/download-rules`).send(rule)).status).toBe(401);
    await stepUp(hamu);
    expect((await hamu.post(`${api}/download-rules`).send({ ...rule, reason: '' })).status).toBe(400);
  });

  it('release a covered request at once, and nothing else', async () => {
    const hamu = await loginAs(DEMO.hamu);
    await stepUp(hamu);
    const created = await hamu.post(`${api}/download-rules`).send(rule);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const daso = await loginAs(DEMO.dasoHealth);

    expect((await daso.post(`${api}/export-requests/preview`).send({ query: listQuery, format: 'csv' })).body.released).toBe(rule.name);
    const made = await request(daso);
    expect(made.body).toMatchObject({ status: 'ready', releasedBy: rule.name, instanceId: null });
    expect((await download(daso, made.body.id)).status).toBe(200);

    expect((await request(daso, { format: 'pdf' })).body.status).toBe('in_approval'); // format not covered
    expect((await request(await loginAs(DEMO.dacoHealth))).body.status).toBe('in_approval'); // role not covered

    await db('reporting.download_rule').where({ id: created.body.id }).update({ max_rows: 1 });
    expect((await request(daso)).body.status).toBe('in_approval'); // too many rows
    await db('reporting.download_rule').where({ id: created.body.id }).update({ max_rows: null, ends_on: '2020-01-01' });
    expect((await request(daso)).body.status).toBe('in_approval'); // ended
    await db('reporting.download_rule').where({ id: created.body.id }).update({ ends_on: null });
    expect((await hamu.patch(`${api}/download-rules/${created.body.id}`).send({ active: false })).status).toBe(200);
    expect((await request(daso)).body.status).toBe('in_approval'); // switched off
    expect((await hamu.get(`${api}/download-rules`)).body.map((x: { id: string }) => x.id)).toContain(created.body.id);
  });

  it('never cover unmasked personal data unless they say so', async () => {
    const hamu = await loginAs(DEMO.hamu);
    await stepUp(hamu);
    const created = await hamu.post(`${api}/download-rules`).send({ name: 'Audit lists', reason: 'Routine audit', users: [(await db('iam.users').where({ email: DEMO.ia }).first('id')).id] });
    const ia = await loginAs(DEMO.ia);
    const personal = { query: { dataset: 'users', columns: ['full_name', 'personal_no'] } };
    const plain = { query: { dataset: 'users', columns: ['full_name'] } };
    expect((await request(ia, plain)).body.status).toBe('ready');
    expect((await request(ia, personal)).body.status).toBe('in_approval');
    await hamu.patch(`${api}/download-rules/${created.body.id}`).send({ includePersonalData: true });
    expect((await request(ia, personal)).body.status).toBe('ready');
  });
});

describe('the approval process is set in Workflows', () => {
  it('uses the most specific variation, for example by report', async () => {
    const hamu = await loginAs(DEMO.hamu);
    await stepUp(hamu);
    const saved = await hamu.post('/api/v1/workflow/routes').send({
      documentType: 'EXP', name: 'Audit trail downloads', conditions: { dataset: ['approvals'], department: [await deptId('HEALTH')] },
      steps: [{ name: 'Head of AMU approves', roles: ['HAMU'], scope: 'county' }],
    });
    expect(saved.status, JSON.stringify(saved.body)).toBe(201);
    const daco = await loginAs(DEMO.dacoHealth);
    const p = await daco.post(`${api}/export-requests/preview`).send({ query: { dataset: 'approvals' }, format: 'csv' });
    expect(p.body.approval.map((s: { name: string }) => s.name)).toEqual(['Head of AMU approves']);
    expect((await daco.post(`${api}/export-requests/preview`).send({ query: { dataset: 'users' }, format: 'csv' })).body.approval[0].name).not.toBe('Head of AMU approves');
  });
});

describe('requests that go wrong, or belong to more than one department', () => {
  const failed = async (userEmail: string) => db('notifications.notification').where({ user_id: await userId(userEmail), event_type: 'export_failed' }).count({ n: '*' }).first().then((r) => Number(r!.n));
  const insert = async (email: string, extra: Record<string, unknown> = {}) => (await db('reporting.export_request').insert({
    user_id: await userId(email), dataset: 'no_such_report', query: JSON.stringify({ dataset: 'no_such_report', filters: [] }), format: 'csv', purpose: 'test', row_count: 1, ...extra,
  }).returning('id'))[0].id as string;

  it('keeps a failed background export waiting while retries remain, then fails it and tells the requester', async () => {
    const id = await insert(DEMO.dasoHealth);
    const before = await failed(DEMO.dasoHealth);
    await expect(runJobNow('reporting.export', { requestId: id }, { last: false })).rejects.toThrow();
    expect((await db('reporting.export_request').where({ id }).first()).status).toBe('preparing');
    expect(await failed(DEMO.dasoHealth)).toBe(before);
    await expect(runJobNow('reporting.export', { requestId: id }, { last: true })).rejects.toThrow();
    expect((await db('reporting.export_request').where({ id }).first()).status).toBe('failed');
    expect(await failed(DEMO.dasoHealth)).toBe(before + 1);
  });

  it('closes an export queued before downloads needed approval, instead of failing on it', async () => {
    const [{ id }] = await db('reporting.export_job').insert({ user_id: await userId(DEMO.dasoHealth), dataset: 'audit', query: '{}', format: 'csv' }).returning('id');
    const before = await failed(DEMO.dasoHealth);
    await runJobNow('reporting.export', { jobId: id });
    await runJobNow('reporting.export', { jobId: id });
    expect((await db('reporting.export_job').where({ id }).first()).status).toBe('failed');
    expect(await failed(DEMO.dasoHealth)).toBe(before + 1);
  });

  it('never serves the file through the general file endpoint, and removes it when it cannot be collected', async () => {
    const daso = await loginAs(DEMO.dasoHealth);
    const made = await request(daso);
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const { file_id: fileId } = await db('reporting.export_request').where({ id: made.body.id }).first();
    expect((await daso.get(`/api/v1/files/${fileId}/download`)).status).toBe(404);
    expect((await (await loginAs(DEMO.hamu)).get(`/api/v1/files/${fileId}/download`)).status).toBe(404);

    await runJobNow('reporting.expire_exports');
    expect(await db('platform.file').where({ id: fileId }).first(), 'kept while it waits for approval').toBeDefined();
    await act(await loginAs(DEMO.dacoHealth), made.body.instanceId, 'reject', 'Not needed');
    await runJobNow('reporting.expire_exports');
    expect(await db('platform.file').where({ id: fileId }).first()).toBeUndefined();
    expect((await get(daso, made.body.id)).body.status).toBe('rejected');
  });

  it('says when nobody is able to approve', async () => {
    const daso = await loginAs(DEMO.dasoHealth);
    const made = await request(daso);
    expect(made.body.noApprover).toBe(false);
    await db('workflow.instance').where({ id: made.body.instanceId }).update({ state: 'exception' });
    expect((await get(daso, made.body.id)).body).toMatchObject({ status: 'in_approval', noApprover: true });
  });

  it('asks someone with two departments which one the download is for, and routes it there', async () => {
    const id = await userId(DEMO.dasoHealth);
    const [health, water] = [await deptId('HEALTH'), await deptId('WATER')];
    await db('iam.user_permission_grants').insert({ user_id: id, permission_key: 'reporting.dataset.export', scope_type: 'department', scope_ids: [water], legal_basis: 'test', granted_by: id });
    invalidateUser(id);
    try {
      const daso = await loginAs(DEMO.dasoHealth);
      const preview = (departmentId?: string) => daso.post(`${api}/export-requests/preview`).send({ query: listQuery, format: 'csv', departmentId });
      const first = (await preview()).body;
      expect(first).toMatchObject({ needsDepartment: true, departmentId: null, approval: [] });
      expect(first.departments.map((d: { id: string }) => d.id).sort()).toEqual([health, water].sort());
      expect((await request(daso)).status).toBe(400);
      expect((await request(daso, { departmentId: '00000000-0000-4000-8000-000000000000' })).status).toBe(403);
      expect((await preview(water)).body.approval.length).toBeGreaterThan(0);
      const made = await request(daso, { departmentId: water });
      expect(made.status, JSON.stringify(made.body)).toBe(201);
      expect((await db('workflow.instance').where({ id: made.body.instanceId }).first()).department_id).toBe(water);
    } finally {
      await db('iam.user_permission_grants').where({ user_id: id }).del();
      invalidateUser(id);
    }
  });
});
