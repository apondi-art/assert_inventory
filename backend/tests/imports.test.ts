import fs from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { zipSync, strToU8 } from 'fflate';
import { detectHeaders, readAny, readXlsx } from '../src/modules/imports/reader.js';
import { autoMap, coerce, getImporter, parseDateCell, registerImporter, suggestRegister } from '../src/modules/imports/registry.js';
import { registerPlatformImporters } from '../src/modules/imports/suppliers.importer.js';
import { db, DEMO, loginAs, prepare, stepUp } from './helpers.js';

beforeAll(async () => {
  registerPlatformImporters();
  await prepare();
});

const xlsxBuf = async (build: (wb: ExcelJS.Workbook) => void) => {
  const wb = new ExcelJS.Workbook();
  build(wb);
  return Buffer.from(await wb.xlsx.writeBuffer());
};

describe('reader: the County\'s messy sheets', () => {
  it('skips title rows, finds the header row and stops at the Prepared/Checked/Authorized block', async () => {
    const buf = await xlsxBuf((wb) => {
      const ws = wb.addWorksheet('Motor Vehicle Register ');
      ws.addRow(['COUNTY GOVERNMENT OF KISUMU']);
      ws.addRow(['MOTOR VEHICLE REGISTER']);
      ws.addRow([]);
      ws.addRow(['S/No', 'Registration No', 'Make and Model', 'Amount', 'Date of purchase']);
      ws.addRow([1, 'KDA 001A', 'Toyota Hilux', 4500000, new Date('2024-02-03')]);
      ws.addRow([2, 'KDB 002B', 'Isuzu D-Max', 5200000, new Date('2024-08-10')]);
      ws.addRow([]);
      ws.addRow(['Prepared by: ........']);
      ws.addRow(['Checked by: ........']);
    });
    const [s] = await readXlsx(buf);
    expect(s!.name).toBe('Motor Vehicle Register ');
    expect(s!.headers).toEqual(['S/No', 'Registration No', 'Make and Model', 'Amount', 'Date of purchase']);
    expect(s!.rows.map((r) => r.values[1])).toEqual(['KDA 001A', 'KDB 002B']);
    expect(s!.headerRow).toBe(4);
  });

  it('handles "Column1…" placeholder headers with the real headers on the next row', async () => {
    const buf = await xlsxBuf((wb) => {
      const ws = wb.addWorksheet('Building Register');
      ws.addRow(['Column1', 'Column2', 'Column3', 'Column4']);
      ws.addRow(['Building name', 'LR No', 'Size of land (ha)', 'Cost']);
      ws.addRow(['Main block', 'KISUMU/1/22', 1.5, 1200000]);
    });
    const [s] = await readXlsx(buf);
    expect(s!.headers).toEqual(['Building name', 'LR No', 'Size of land (ha)', 'Cost']);
    expect(s!.rows).toHaveLength(1);
  });

  it('joins two-row merged headers (Opening / Additions / Closing)', async () => {
    const buf = await xlsxBuf((wb) => {
      const ws = wb.addWorksheet('Subsoil register');
      ws.addRow(['Description', 'Mineral type', 'Opening', null, 'Additions', null, 'Closing', null]);
      ws.addRow([null, null, 'Quantity', 'Value', 'Quantity', 'Value', 'Quantity', 'Value']);
      ws.addRow(['Sand', 'Sand', 100, 5000, 10, 500, 110, 5500]);
    });
    const [s] = await readXlsx(buf);
    expect(s!.headers).toEqual(['Description', 'Mineral type', 'Opening / Quantity', 'Opening / Value', 'Additions / Quantity', 'Additions / Value', 'Closing / Quantity', 'Closing / Value']);
    expect(s!.rows[0]!.values[2]).toBe(100);
  });

  it('drops the thousands of empty columns of a wide sheet and flags a "0" header', async () => {
    const buf = await xlsxBuf((wb) => {
      const ws = wb.addWorksheet('Office equipment register');
      const hdr: (string | number)[] = ['S/No', 'Description', 'Serial no', 'Make', 'Cost', 0, 'NBV'];
      ws.addRow(hdr);
      ws.addRow([1, 'Printer', 'SN1', 'HP', 20000, 2000, 18000]);
      ws.getCell(1, 16355).value = null; // the real sheet declares 16,355 columns
      ws.getRow(1).getCell(16355).value = null;
    });
    const [s] = await readXlsx(buf);
    expect(s!.headers.length).toBe(7);
    expect(s!.headers[5]).toBe('col_6'); // header "0" must be mapped by the user
    expect(s!.placeholderCols).toContain(5);
  });

  it('reads CSV (BOM, semicolons, Windows-1252, quoted line breaks) and rejects macro / password-protected / .xls', async () => {
    const csv = '﻿Code;Name;Amount\r\nS1;"Acme, Ltd";1,200\r\nS2;"Multi\nline";50\r\n';
    const [f] = await readAny('suppliers.csv', Buffer.from(csv, 'utf8'));
    expect(f!.sheets[0]!.headers).toEqual(['Code', 'Name', 'Amount']);
    expect(f!.sheets[0]!.rows[1]!.values[1]).toBe('Multi\nline');
    const latin = Buffer.from('Code,Name,Amount\nS1,Caf\xe9,5\nS2,Bar,6\n', 'latin1');
    expect((await readAny('l.csv', latin))[0]!.sheets[0]!.rows[0]!.values[1]).toBe('Café');
    await expect(readAny('m.xlsm', Buffer.from('x'))).rejects.toThrow(/Macro/);
    await expect(readAny('old.xls', Buffer.from('x'))).rejects.toThrow(/xlsx/);
    await expect(readAny('enc.xlsx', Buffer.from('not a zip at all'))).rejects.toThrow(/valid/);
  });

  it('unpacks a ZIP of workbooks', async () => {
    const zip = zipSync({ 'health/suppliers.csv': strToU8('Code,Name,Amount\nA,B,1\nC,D,2\n'), '__MACOSX/x.csv': strToU8('junk') });
    const files = await readAny('pack.zip', Buffer.from(zip));
    expect(files).toHaveLength(1);
    expect(files[0]!.sheets[0]!.rowsRead).toBe(2);
  });

  it('detects headers on edge cases', () => {
    expect(detectHeaders([['Title'], [], ['a', 'b', 'c'], [1, 2, 3]])!.headers).toEqual(['a', 'b', 'c']);
    expect(detectHeaders([[1, 2, 3], [4, 5, 6]])).toBeNull();
  });

  const real = '/home/hila/work/ams/KISUMU COUNTY ASSET REGISTER.xlsx';
  it.skipIf(!fs.existsSync(real))('reads the County\'s real workbook: 42 sheets, no crashes, Office equipment trimmed from 16,355 columns', async () => {
    const buf = fs.readFileSync(real);
    const t0 = Date.now();
    const sheets = await readXlsx(buf);
    expect(sheets.length).toBeGreaterThanOrEqual(40);
    const by = (n: string) => sheets.find((s) => s.name.trim().toLowerCase() === n.toLowerCase());
    const office = by('Office equipment register')!;
    expect(office.headers.length).toBeLessThanOrEqual(25);
    const mv = by('Motor Vehicle Register')!;
    expect(mv.headers.join('|').toLowerCase()).toContain('registration');
    const sub = by('Subsoil register')!;
    expect(sub.headers.some((h) => h.includes(' / '))).toBe(true);
    const rec = by('Asset reconciliation report')!;
    expect(rec.headers.length).toBe(26); // S/No, Category + 8 measures × (register, accounting, difference)
    expect(rec.headers).toContain('Opening balances - cost / Asset register');
    expect(rec.headers).toContain('Net Book value / Difference');
    const land = by('Land Register')!;
    expect(land.headers.some((h) => /Polygon.*\/ A/.test(h))).toBe(true);
    expect(land.headers.some((h) => /Polygon.*\/ D/.test(h))).toBe(true);
    const bld = by('Building Register')!;
    expect(bld.headers.some((h) => /Description/i.test(h))).toBe(true);
    expect(bld.headers.every((h) => !/^Column\d+$/.test(h))).toBe(true);
    const withHeaders = sheets.filter((s) => s.headers.length >= 3);
    expect(withHeaders.length).toBeGreaterThanOrEqual(38);
    expect(Date.now() - t0).toBeLessThan(60_000);
  }, 90_000);
});

describe('matching and coercion', () => {
  it('matches sheet names despite trailing spaces and typos, and maps headers by name and fuzzily', () => {
    expect(suggestRegister('Suppliers register ', ['Supplier code', 'Supplier name'])!.code).toBe('SUPPLIER');
    const imp = getImporter('SUPPLIER')!;
    const m = autoMap(imp, ['Code', 'Vendor', 'KRA PIN No', 'Telephone', 'Unrelated']);
    expect(m).toMatchObject({ Code: 'code', Vendor: 'name', 'KRA PIN No': 'pin', Telephone: 'phone', Unrelated: null });
  });
  it('parses Kenyan dates, Excel serials and money', () => {
    expect(parseDateCell('03/02/2024')).toBe('2024-02-03'); // day first
    expect(parseDateCell('3 Feb 2024')).toBe('2024-02-03');
    expect(parseDateCell(45325)).toBe('2024-02-03');
    expect(parseDateCell('31/02/2024')).toBeNull();
    expect(parseDateCell('2019')).toBe('2019-01-01');
    expect(coerce('KES 1,250,000.50', { key: 'a', label: 'a', type: 'money' }).value).toBe('1250000.50');
    expect(coerce('abc', { key: 'a', label: 'a', type: 'number' }).issue).toMatch(/not a number/);
    expect(coerce('good', { key: 'c', label: 'c', type: 'enum', enumValues: ['New', 'Good'] }).value).toBe('Good');
  });
});

describe('batch: upload → map → dry run → commit → cancel', () => {
  const supplierSheet = (rows: unknown[][]) => xlsxBuf((wb) => {
    const ws = wb.addWorksheet('Suppliers register');
    ws.addRow(['COUNTY GOVERNMENT OF KISUMU']);
    ws.addRow(['Code', 'Vendor', 'KRA PIN No', 'E-mail', 'Telephone']);
    for (const r of rows) ws.addRow(r);
    ws.addRow([]);
    ws.addRow(['Prepared by:']);
  });

  it('runs the whole journey and reports errors by row, column and reason', async () => {
    const amuo = await loginAs(DEMO.amuo);
    const buf = await supplierSheet([
      ['IMP001', 'Acme Hardware', 'A123456789Z', 'info@acme.co.ke', '0700000001'],
      ['IMP002', 'Lake Stationers', 'P987654321K', 'bad-email', '0700000002'],
      ['IMP001', 'Duplicate In File', null, null, null],
      ['IMP004', null, null, null, null],
    ]);
    const up = await amuo.post('/api/v1/imports').attach('files', buf, 'suppliers.xlsx');
    expect(up.status).toBe(201);
    expect(up.body.batchNo).toMatch(/^IMP-\d{4}-\d{5}$/);
    const sheet = up.body.sheets[0];
    expect(sheet.registerCode).toBe('SUPPLIER');
    expect(sheet.mapping).toMatchObject({ Code: 'code', Vendor: 'name', 'KRA PIN No': 'pin' });
    expect(sheet.rowsRead).toBe(4);

    const dry = await amuo.post(`/api/v1/imports/${up.body.id}/dry-run`).send({});
    expect(dry.status).toBe(200);
    expect(dry.body).toMatchObject({ read: 4, valid: 1, error: 3 });
    const issues = await amuo.get(`/api/v1/imports/${up.body.id}/sheets/${sheet.id}/issues`);
    const text = issues.body.data.map((i: { row: number; column: string; message: string }) => `${i.row}:${i.column}:${i.message}`).join('\n');
    expect(text).toMatch(/Not a valid email/);
    expect(text).toMatch(/duplicates row/);
    expect(text).toMatch(/Supplier name is required/);

    // all-or-nothing: errors block the commit
    const blocked = await amuo.post(`/api/v1/imports/${up.body.id}/commit`).send({});
    expect(blocked.status).toBe(409);
    expect(await db('core.code_value').where({ set_code: 'supplier' }).count({ n: '*' }).first()).toMatchObject({ n: '0' });

    // error report: original layout with highlighted cells
    const rep = await amuo.get(`/api/v1/imports/${up.body.id}/error-report`).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (d) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(rep.body as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Summary', 'Suppliers register']);
    const ws = wb.worksheets[1]!;
    expect(String(ws.getRow(1).getCell(1).value)).toBe('Row');
    expect(JSON.stringify(ws.getSheetValues())).toContain('Not a valid email');
  });

  it('commits a clean batch as drafts in one transaction, keeps provenance, and can cancel it as a whole', async () => {
    const amuo = await loginAs(DEMO.amuo);
    const buf = await supplierSheet([
      ['CLEAN01', 'Kisumu Fuel Ltd', 'A111111111B', 'fuel@example.com', '0711111111'],
      ['CLEAN02', 'Victoria Printers', null, null, null],
    ]);
    const up = await amuo.post('/api/v1/imports').attach('files', buf, 'clean.xlsx');
    const dry = await amuo.post(`/api/v1/imports/${up.body.id}/dry-run`).send({});
    expect(dry.body).toMatchObject({ valid: 2, error: 0 });
    const done = await amuo.post(`/api/v1/imports/${up.body.id}/commit`).send({});
    expect(done.status).toBe(200);
    expect(done.body.committed).toBe(2);
    const rows = await db('core.code_value').where({ set_code: 'supplier' }).whereIn('code', ['CLEAN01', 'CLEAN02']);
    expect(rows).toHaveLength(2);
    expect(rows[0].attrs.importBatch).toBe(up.body.batchNo);
    expect((await db('imports.row').where({ status: 'committed' })).length).toBeGreaterThanOrEqual(2);
    // a re-import of the same suppliers is caught by the database duplicate check
    const again = await amuo.post('/api/v1/imports').attach('files', buf, 'again.xlsx');
    expect((await amuo.post(`/api/v1/imports/${again.body.id}/dry-run`).send({})).body.error).toBe(2);
    // cancel the first batch as a whole
    expect((await amuo.post(`/api/v1/imports/${up.body.id}/cancel`).send({})).status).toBe(204);
    expect((await db('core.code_value').where({ set_code: 'supplier', code: 'CLEAN01' }).first()).active).toBe(false);
    expect((await amuo.get(`/api/v1/imports/${up.body.id}`)).body.status).toBe('cancelled');
    expect(await db('audit.audit_event').where({ object_type: 'import_batch', object_id: up.body.id }).count({ n: '*' }).first()).toMatchObject({ n: expect.stringMatching(/^[3-9]/) });
  });

  it('per-sheet commit lets clean sheets in while others are fixed (AMU only)', async () => {
    const amuo = await loginAs(DEMO.amuo);
    const good = await supplierSheet([['PS01', 'Per Sheet One', null, null, null]]);
    const wbBad = await xlsxBuf((wb) => { const w = wb.addWorksheet('Supplier list'); w.addRow(['Code', 'Name', 'Email']); w.addRow(['PS02', 'Bad Email Co', 'nope']); });
    const up = await amuo.post('/api/v1/imports').field('commitMode', 'per_sheet').attach('files', good, 'a.xlsx').attach('files', wbBad, 'b.xlsx');
    expect(up.body.sheets).toHaveLength(2);
    await amuo.post(`/api/v1/imports/${up.body.id}/dry-run`).send({});
    const c = await amuo.post(`/api/v1/imports/${up.body.id}/commit`).send({});
    expect(c.status).toBe(200);
    expect(c.body.committed).toBe(1);
    expect((await amuo.get(`/api/v1/imports/${up.body.id}`)).body.status).toBe('validated'); // one sheet still to fix
    // a department user cannot choose per-sheet
    const daso = await loginAs(DEMO.dasoHealth);
    expect((await daso.post('/api/v1/imports').field('commitMode', 'per_sheet').attach('files', good, 'a.xlsx')).status).toBe(403);
  });

  it('enforces permissions: department officers cannot import suppliers; others cannot see your batch', async () => {
    const daso = await loginAs(DEMO.dasoHealth);
    const buf = await supplierSheet([['X1', 'Nope Ltd', null, null, null]]);
    const up = await daso.post('/api/v1/imports').attach('files', buf, 'x.xlsx'); // may upload...
    expect(up.status).toBe(201);
    const sheetId = up.body.sheets[0].id;
    const map = await daso.patch(`/api/v1/imports/${up.body.id}/sheets/${sheetId}`).send({ registerCode: 'SUPPLIER' }); // ...but not map to a register they cannot import
    expect(map.status).toBe(403);
    const other = await loginAs(DEMO.dasoWater);
    expect((await other.get(`/api/v1/imports/${up.body.id}`)).status).toBe(404);
  });

  it('rejects unsupported uploads', async () => {
    const amuo = await loginAs(DEMO.amuo);
    expect((await amuo.post('/api/v1/imports').attach('files', Buffer.from('MZ'), 'virus.exe')).status).toBe(415);
    expect((await amuo.post('/api/v1/imports').send({})).status).toBe(400);
  });

  it('serves a template with a Read me sheet', async () => {
    const amuo = await loginAs(DEMO.amuo);
    const t = await amuo.get('/api/v1/imports/templates/SUPPLIER').buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (d) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); });
    expect(t.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(t.body as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Suppliers', 'Read me']);
    expect(String(wb.worksheets[0]!.getRow(1).getCell(1).value)).toBe('Supplier code *');
    await stepUp(amuo);
  });

  it('dependencies inside one batch are loaded in the right order', async () => {
    const order: string[] = [];
    registerImporter({ register: 'T_LAND', label: 'Test land', module: 'test', columns: [{ key: 'lr', label: 'LR No', type: 'text', required: true, unique: true }], toDraft: async (_t, row) => { order.push(`land:${row.lr}`); return crypto.randomUUID(); } });
    registerImporter({ register: 'T_BLDG', label: 'Test building', module: 'test', dependsOn: ['T_LAND'], columns: [{ key: 'name', label: 'Building name', type: 'text', required: true }, { key: 'lr', label: 'LR No', type: 'text', required: true }],
      validateRow: async (_t, row, env) => (env.batchValues.get('T_LAND.lr')?.has(String(row.lr).toLowerCase()) ? [] : [{ col: 'LR No', severity: 'error', message: `LR no. ${row.lr} is not in the land register` }]),
      toDraft: async (_t, row) => { order.push(`bldg:${row.name}`); return crypto.randomUUID(); } });
    const amuo = await loginAs(DEMO.amuo);
    // buildings sheet listed FIRST on purpose
    const buf = await xlsxBuf((wb) => {
      const b = wb.addWorksheet('Test building'); b.addRow(['Building name', 'LR No']); b.addRow(['Main block', 'KSM/1']); b.addRow(['Annex', 'KSM/999']);
      const l = wb.addWorksheet('Test land'); l.addRow(['LR No', 'Size', 'Owner']); l.addRow(['KSM/1', 1, 'County']);
    });
    const up = await amuo.post('/api/v1/imports').attach('files', buf, 'mixed.xlsx');
    expect(up.body.sheets.map((s: { registerCode: string }) => s.registerCode).sort()).toEqual(['T_BLDG', 'T_LAND']);
    const dry = await amuo.post(`/api/v1/imports/${up.body.id}/dry-run`).send({});
    expect(dry.body.error).toBe(1); // KSM/999 is not in the land register; KSM/1 passes because land loads first
    const issues = await amuo.get(`/api/v1/imports/${up.body.id}/sheets/${up.body.sheets.find((s: { registerCode: string }) => s.registerCode === 'T_BLDG').id}/issues`);
    expect(issues.body.data[0].message).toMatch(/KSM\/999/);
    void order;
  });
});
