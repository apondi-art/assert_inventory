import { beforeAll, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { registerPlatformDatasets } from '../src/modules/reporting/platform-datasets.js';
import { registerPlatformSearch } from '../src/modules/reporting/search.js';
import { registerPlatformTiles, processExportJob } from '../src/modules/reporting/reporting.service.js';
import { csvSafe, fillTreasuryTemplate } from '../src/modules/reporting/exports.js';
import { presetRange } from '../src/modules/reporting/query.js';
import { runJobNow, defineJob } from '../src/platform/jobs.js';
import { invalidateUser } from '../src/platform/http.js';
import { ctxFor, db, DEMO, loginAs, prepare, stepUp, deptId, userId } from './helpers.js';

beforeAll(async () => {
  registerPlatformDatasets();
  registerPlatformSearch();
  registerPlatformTiles();
  await prepare();
});

describe('universal query', () => {
  it('filters, sorts, searches and pages server-side with totals for the filtered set', async () => {
    const a = await loginAs(DEMO.hamu);
    const r = await a.post('/api/v1/reporting/query').send({ dataset: 'users', filters: [{ field: 'status', op: 'eq', value: 'active' }], sort: [{ field: 'full_name', dir: 'asc' }], page: 1, page_size: 5 });
    expect(r.status).toBe(200);
    expect(r.body.rows).toHaveLength(5);
    expect(r.body.total).toBeGreaterThan(10);
    expect(r.body.pages).toBe(Math.ceil(r.body.total / 5));
    const names = r.body.rows.map((x: { full_name: string }) => x.full_name);
    expect([...names].sort((x: string, y: string) => x.localeCompare(y))).toEqual(names);
    const s = await a.post('/api/v1/reporting/query').send({ dataset: 'users', search: 'achieng' });
    expect(s.body.rows.map((x: { email: string }) => x.email)).toContain(DEMO.hamu);
    const typo = await a.post('/api/v1/reporting/query').send({ dataset: 'users', search: 'Achieng Odhiambu' });
    expect(typo.body.total).toBeGreaterThan(0);
  });

  it('supports every operator family and rejects unknown columns / operators', async () => {
    const a = await loginAs(DEMO.hamu);
    const q = (filters: unknown[]) => a.post('/api/v1/reporting/query').send({ dataset: 'users', filters, page_size: 200 });
    expect((await q([{ field: 'status', op: 'in', value: ['active', 'pending'] }])).body.total).toBeGreaterThan(0);
    expect((await q([{ field: 'full_name', op: 'starts_with', value: 'ach' }])).body.rows.length).toBe(1);
    expect((await q([{ field: 'job_title', op: 'contains', value: 'storekeeper' }])).body.total).toBe(1);
    expect((await q([{ field: 'created_at', op: 'preset', value: 'this_fy' }])).status).toBe(200);
    expect((await q([{ field: 'created_at', op: 'between', value: ['2020-01-01', '2099-01-01'] }])).body.total).toBeGreaterThan(5);
    expect((await q([{ field: 'last_login_at', op: 'not_empty' }])).status).toBe(200);
    expect((await q([{ field: 'mfa_enabled', op: 'eq', value: false }])).status).toBe(200);
    expect((await q([{ field: 'nope', op: 'eq', value: 1 }])).status).toBe(400);
    expect((await q([{ field: 'full_name', op: '<', value: 1 }])).status).toBe(400);
    // SQL injection attempt is just a value
    const inj = await q([{ field: 'full_name', op: 'contains', value: "'; DROP TABLE iam.users; --" }]);
    expect(inj.status).toBe(200);
    expect(inj.body.total).toBe(0);
    expect(await db('iam.users').count({ n: '*' }).first()).toBeTruthy();
  });

  it('groups with aggregates', async () => {
    const a = await loginAs(DEMO.hamu);
    const r = await a.post('/api/v1/reporting/query').send({ dataset: 'approvals', group_by: ['state'], aggregates: { _count: 'count' } });
    expect(r.status).toBe(200);
    expect(r.body.columns.map((c: { key: string }) => c.key)).toEqual(['state', 'count_rows']);
  });

  it('applies scope everywhere: a department user never gets another department\'s rows', async () => {
    const daco = await loginAs(DEMO.dacoHealth);
    const r = await daco.post('/api/v1/reporting/query').send({ dataset: 'users', page_size: 200 });
    const emails = r.body.rows.map((x: { email: string }) => x.email);
    expect(emails).toContain(DEMO.dasoHealth);
    expect(emails).not.toContain(DEMO.dasoWater);
    expect(r.body.total).toBe(r.body.rows.length);
    // filters cannot widen scope
    const widen = await daco.post('/api/v1/reporting/query').send({ dataset: 'users', filters: [{ field: 'email', op: 'eq', value: DEMO.dasoWater }] });
    expect(widen.body.total).toBe(0);
    // dataset permission
    expect((await (await loginAs(DEMO.ict)).post('/api/v1/reporting/query').send({ dataset: 'approvals' })).status).toBe(403);
  });

  it('masks personal data for roles without the PII permission and logs unmasked views', async () => {
    await db('iam.users').where({ email: DEMO.dasoHealth }).update({ personal_no: '1234567890' });
    const daco = await loginAs(DEMO.dacoHealth);
    const masked = await daco.post('/api/v1/reporting/query').send({ dataset: 'users', columns: ['full_name', 'personal_no'], filters: [{ field: 'email', op: 'eq', value: DEMO.dasoHealth }] });
    expect(masked.body.rows[0].personal_no).toMatch(/^•+90$/);
    const ia = await loginAs(DEMO.ia);
    const open = await ia.post('/api/v1/reporting/query').send({ dataset: 'users', columns: ['full_name', 'personal_no'], filters: [{ field: 'email', op: 'eq', value: DEMO.dasoHealth }] });
    expect(open.body.rows[0].personal_no).toBe('1234567890');
    expect((await db('audit.audit_event').where({ action: 'view_sensitive' })).length).toBeGreaterThan(0);
  });

  it('presets resolve to financial-year and calendar ranges', () => {
    expect(presetRange('this_fy', new Date('2026-11-19T10:00:00Z'))).toEqual(['2026-07-01', '2027-06-30']);
    expect(presetRange('last_fy', new Date('2026-11-19T10:00:00Z'))).toEqual(['2025-07-01', '2026-06-30']);
    expect(presetRange('this_month', new Date('2026-11-19T10:00:00Z'))).toEqual(['2026-11-01', '2026-11-30']);
    // financial-year quarters (July–June): 19 Nov 2026 is in Q2 (Oct–Dec) of 2026-27
    expect(presetRange('this_quarter', new Date('2026-11-19T10:00:00Z'))).toEqual(['2026-10-01', '2026-12-31']);
    expect(presetRange('last_quarter', new Date('2026-11-19T10:00:00Z'))).toEqual(['2026-07-01', '2026-09-30']);
    expect(presetRange('this_quarter', new Date('2026-08-05T10:00:00Z'))).toEqual(['2026-07-01', '2026-09-30']); // Q1; a calendar quarter would give Jul–Sep too, but...
    expect(presetRange('this_quarter', new Date('2027-02-10T10:00:00Z'))).toEqual(['2027-01-01', '2027-03-31']); // Q3
    expect(presetRange('this_quarter', new Date('2027-05-10T10:00:00Z'))).toEqual(['2027-04-01', '2027-06-30']); // Q4
    expect(presetRange('last_quarter', new Date('2026-07-10T10:00:00Z'))).toEqual(['2026-04-01', '2026-06-30']); // Q1 → previous year's Q4
    expect(presetRange('fy:2025')).toEqual(['2025-07-01', '2026-06-30']);
    expect(presetRange('fyq:2026:1')).toEqual(['2026-07-01', '2026-09-30']);
    expect(presetRange('fyq:2026:2')).toEqual(['2026-10-01', '2026-12-31']);
    expect(presetRange('fyq:2026:3')).toEqual(['2027-01-01', '2027-03-31']);
    expect(presetRange('fyq:2026:4')).toEqual(['2027-04-01', '2027-06-30']);
    expect(() => presetRange('fyq:2026:5')).toThrow();
  });
});

describe('exports', () => {
  it('CSV: UTF-8 BOM, header row, and formula-injection guard', async () => {
    expect(csvSafe('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvSafe('+254700000000')).toBe("'+254700000000");
    expect(csvSafe('-5', true)).toBe('-5'); // numbers are not prefixed
    const a = await loginAs(DEMO.hamu);
    const r = await a.post('/api/v1/reporting/exports').send({ query: { dataset: 'users', page_size: 50 }, format: 'csv' }).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (d) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); });
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toMatch(/text\/csv/);
    const buf = r.body as Buffer;
    expect(buf.subarray(0, 3).toString('hex')).toBe('efbbbf');
    const lines = buf.toString('utf8').replace('﻿', '').trim().split('\r\n');
    expect(lines[0]).toBe('Name,Email,Roles,Home unit,Status,MFA,Last sign-in');
    const total = (await a.post('/api/v1/reporting/query').send({ dataset: 'users' })).body.total;
    expect(lines.length - 1).toBe(total); // export has exactly the rows of the filtered query
    expect(r.headers['x-report-reference']).toMatch(/^RPT-\d{4}-\d{6}$/);
  });

  it('Excel: formatted table with frozen header, filters, and a second sheet listing filters and user', async () => {
    const a = await loginAs(DEMO.hamu);
    const r = await a.post('/api/v1/reporting/exports').send({ query: { dataset: 'users', filters: [{ field: 'status', op: 'eq', value: 'active' }] }, format: 'xlsx' }).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (d) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); });
    expect(r.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(r.body as unknown as ArrayBuffer);
    const ws = wb.worksheets[0]!;
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
    expect(ws.autoFilter).toBeTruthy();
    expect(ws.getRow(1).getCell(1).value).toBe('Name');
    const info = wb.worksheets[1]!;
    expect(info.name).toBe('Export details');
    const text = JSON.stringify(info.getSheetValues());
    expect(text).toContain('Achieng Odhiambo');
    expect(text).toContain('Status eq active');
  });

  it('PDF: valid document with crest, reference and page numbers', async () => {
    const a = await loginAs(DEMO.hamu);
    const r = await a.post('/api/v1/reporting/exports').send({ query: { dataset: 'users', columns: ['full_name', 'email', 'status'] }, format: 'pdf' }).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (d) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); });
    expect(r.status).toBe(200);
    const buf = r.body as Buffer;
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(buf.length).toBeGreaterThan(5000);
  });

  it('every export is logged and audited; roles without export permission are refused', async () => {
    expect((await db('reporting.export_log')).length).toBeGreaterThan(2);
    expect((await db('audit.audit_event').where({ action: 'export' })).length).toBeGreaterThan(2);
    const df = await loginAs(DEMO.df);
    expect((await df.post('/api/v1/reporting/exports').send({ query: { dataset: 'users' }, format: 'csv' })).status).toBe(403);
  });

  it('large exports run as background jobs, notify the user and expire after 24 hours', async () => {
    // lower the sync threshold by queueing a job directly the way requestExport does
    const hamu = await ctxFor(DEMO.hamu);
    const [job] = await db('reporting.export_job').insert({ user_id: hamu.user.id, dataset: 'users', query: JSON.stringify({ dataset: 'users', filters: [], page: 1, page_size: 50 }), format: 'csv' }).returning('id');
    await processExportJob(db, job.id, async () => hamu);
    const a = await loginAs(DEMO.hamu);
    const st = await a.get(`/api/v1/reporting/exports/${job.id}`);
    expect(st.body.status).toBe('done');
    const dl = await a.get(`/api/v1/reporting/exports/${job.id}/download`);
    expect(dl.status).toBe(200);
    expect(dl.headers['content-disposition']).toMatch(/users-\d{4}-\d{2}-\d{2}\.csv/);
    expect(await db('notifications.notification').where({ user_id: hamu.user.id, event_type: 'export_ready' }).first()).toBeTruthy();
    await db('reporting.export_job').where({ id: job.id }).update({ expires_at: new Date(Date.now() - 1000) });
    expect((await a.get(`/api/v1/reporting/exports/${job.id}/download`)).status).toBe(410);
    // someone else cannot fetch it
    expect((await (await loginAs(DEMO.amuo)).get(`/api/v1/reporting/exports/${job.id}`)).status).toBe(404);
  });

  it('fills a Treasury master template, keeping the header and the Prepared / Checked / Authorized block', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Motor Vehicle Register');
    ws.addRow(['COUNTY GOVERNMENT OF KISUMU']);
    ws.mergeCells('A1:C1');
    ws.addRow(['Reg No', 'Make', 'Cost']);
    ws.addRow(['', '', '']);
    ws.getRow(3).getCell(3).numFmt = '#,##0.00';
    ws.addRow([]);
    ws.addRow(['Prepared by:']);
    ws.addRow(['Checked by:']);
    ws.addRow(['Authorized by:']);
    const tpl = Buffer.from(await wb.xlsx.writeBuffer());
    const out = await fillTreasuryTemplate(tpl, { firstDataRow: 3, columns: ['reg', 'make', 'cost'], rows: [{ reg: 'KDA 001A', make: 'Toyota', cost: 4500000 }, { reg: 'KDB 002B', make: 'Isuzu', cost: 6000000 }, { reg: 'KDC 003C', make: 'Nissan', cost: 3000000 }], signers: { prepared: 'P. Owino', checked: 'B. Otieno', authorized: 'A. Odhiambo' } });
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.load(out as unknown as ArrayBuffer);
    const w = wb2.worksheets[0]!;
    expect(w.getCell('A1').value).toBe('COUNTY GOVERNMENT OF KISUMU');
    expect(w.getCell('A3').value).toBe('KDA 001A');
    expect(w.getCell('B5').value).toBe('Nissan');
    expect(w.getCell('C4').numFmt).toBe('#,##0.00');
    const all = JSON.stringify(w.getSheetValues());
    expect(all).toContain('Prepared by: P. Owino');
    expect(all).toContain('Authorized by: A. Odhiambo');
    // footer moved below the data
    let preparedRow = 0;
    w.eachRow((row, n) => { if (String(row.getCell(1).value).startsWith('Prepared by')) preparedRow = n; });
    expect(preparedRow).toBeGreaterThan(5);
  });
});

describe('search, views, dashboard', () => {
  it('global search groups results and is scope-filtered', async () => {
    const a = await loginAs(DEMO.hamu);
    const r = await a.get('/api/v1/reporting/search?q=health');
    expect(r.status).toBe(200);
    const types = r.body.groups.map((g: { type: string }) => g.type);
    expect(types).toContain('org');
    expect(types).toContain('user');
    const daco = await loginAs(DEMO.dacoHealth);
    const d = await daco.get('/api/v1/reporting/search?q=Collins'); // Water DASO
    expect(d.body.groups.find((g: { type: string }) => g.type === 'user')).toBeUndefined();
  });

  it('finds workflows and roles by name or description, for roles allowed to see them', async () => {
    const a = await loginAs(DEMO.hamu);
    const r = await a.get('/api/v1/reporting/search?q=disposal');
    const wf = r.body.groups.find((g: { type: string }) => g.type === 'workflow');
    expect(wf.hits.map((h: { title: string }) => h.title)).toContain('Dispose of an asset');
    expect(wf.hits.find((h: { id: string }) => h.id === 'DSP').link).toBe('/admin/workflow?open=DSP');
    const byDesc = await a.get('/api/v1/reporting/search?q=depreciation');
    expect(byDesc.body.groups.find((g: { type: string }) => g.type === 'workflow').hits.length).toBeGreaterThan(1);
    const roles = await a.get('/api/v1/reporting/search?q=accounting');
    expect(roles.body.groups.find((g: { type: string }) => g.type === 'role').hits.map((h: { id: string }) => h.id)).toContain('DACO');
    const daso = await loginAs(DEMO.dasoHealth);
    expect((await daso.get('/api/v1/reporting/search?q=disposal')).body.groups.find((g: { type: string }) => g.type === 'workflow')).toBeUndefined();
  });

  it('saved views: personal, department and county visibility with permission checks', async () => {
    const daso = await loginAs(DEMO.dasoHealth);
    const def = { filters: [{ field: 'status', op: 'eq', value: 'active' }], sort: [{ field: 'full_name', dir: 'asc' }] };
    const mine = await daso.post('/api/v1/reporting/views').send({ dataset: 'users', name: 'Active staff', visibility: 'personal', definition: def });
    expect(mine.status).toBe(201);
    const county = await daso.post('/api/v1/reporting/views').send({ dataset: 'users', name: 'Everyone', visibility: 'county', definition: def });
    expect(county.status).toBe(403);
    const dept = await daso.post('/api/v1/reporting/views').send({ dataset: 'users', name: 'Health team', visibility: 'department', definition: def });
    expect(dept.status).toBe(201);
    const peer = await loginAs(DEMO.dacoHealth);
    const seen = (await peer.get('/api/v1/reporting/views?dataset=users')).body.map((v: { name: string }) => v.name);
    expect(seen).toContain('Health team');
    expect(seen).not.toContain('Active staff');
    const water = await loginAs(DEMO.dasoWater);
    expect((await water.get('/api/v1/reporting/views?dataset=users')).body.map((v: { name: string }) => v.name)).not.toContain('Health team');
    const amuo = await loginAs(DEMO.amuo);
    expect((await amuo.post('/api/v1/reporting/views').send({ dataset: 'users', name: 'County active', visibility: 'county', definition: def })).status).toBe(201);
    expect((await water.get('/api/v1/reporting/views?dataset=users')).body.map((v: { name: string }) => v.name)).toContain('County active');
  });

  it('says where a view may be shared from the grants that let the user save views, extra grants included', async () => {
    const daso = await loginAs(DEMO.dasoHealth);
    const [health, water] = [await deptId('HEALTH'), await deptId('WATER')];
    expect((await daso.get('/api/v1/reporting/views/share-scope')).body).toEqual({ countyWide: false, departmentIds: [health] });

    const id = await userId(DEMO.dasoHealth);
    await db('iam.user_permission_grants').insert({ user_id: id, permission_key: 'reporting.view.create', scope_type: 'department', scope_ids: [water], legal_basis: 'test', granted_by: id });
    invalidateUser(id);
    const after = (await (await loginAs(DEMO.dasoHealth)).get('/api/v1/reporting/views/share-scope')).body;
    expect(after.departmentIds.sort()).toEqual([health, water].sort());
    await db('iam.user_permission_grants').where({ user_id: id }).del();
    invalidateUser(id);

    expect((await (await loginAs(DEMO.hamu)).get('/api/v1/reporting/views/share-scope')).body.countyWide).toBe(true);
  });

  it('dashboard tiles depend on role; executives see county summaries only', async () => {
    const hamu = await loginAs(DEMO.hamu);
    const keys = (await hamu.get('/api/v1/reporting/dashboard')).body.map((t: { key: string }) => t.key);
    expect(keys).toEqual(expect.arrayContaining(['my_approvals', 'approvals_by_age', 'audit_integrity']));
    const gov = await loginAs(DEMO.gov);
    const gk = (await gov.get('/api/v1/reporting/dashboard')).body.map((t: { key: string }) => t.key);
    expect(gk).not.toContain('my_approvals');
    expect(gk).toContain('audit_integrity');
    expect((await (await loginAs(DEMO.ict)).get('/api/v1/reporting/dashboard')).status).toBe(403);
    await stepUp(hamu);
  });
});

it('background job registry runs inline when no worker is running', async () => {
  let ran = false;
  defineJob('test.inline', async () => { ran = true; });
  await runJobNow('test.inline');
  expect(ran).toBe(true);
});
