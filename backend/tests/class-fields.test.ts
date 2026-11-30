import { describe, it, expect, beforeAll } from 'vitest';
import { db, deptId, loginAs, DEMO, prepare, ctxFor } from './helpers.js';
import { CLASS_FIELDS, CLASS_STANDARD_FIELDS, parseClassAttrs, parseGps, allClassFields } from '../src/modules/assets/class-fields.js';
import { ASSET_CLASSES, postRegistration } from '../src/modules/assets/assets.service.js';
import { registerAssetHandlers } from '../src/modules/assets/handlers.js';
import { moveFreeTextGps, up as moveLandGpsText } from '../src/modules/assets/migrations/20270103_1000_assets_land_gps_free_text.js';

describe('class-specific asset fields', () => {
  it('defines fields for every asset class', () => {
    for (const c of ASSET_CLASSES) { expect(CLASS_FIELDS[c], c).toBeDefined(); expect(CLASS_STANDARD_FIELDS[c], c).toBeDefined(); }
    expect(CLASS_STANDARD_FIELDS.LAND.serialNo).toBeUndefined();
    expect(CLASS_STANDARD_FIELDS.LAND.modeOfAcquisition).toBeDefined();
    expect(CLASS_STANDARD_FIELDS.ICT.serialNo).toBeDefined();
    expect(CLASS_STANDARD_FIELDS.MV.serialNo).toBeUndefined();
    expect(CLASS_STANDARD_FIELDS.MV.yearOfPurchase).toBeDefined();
    expect(CLASS_FIELDS.LAND.map((f) => f.key)).toEqual(expect.arrayContaining(['title_no', 'ownership_document', 'size_ha']));
    expect(CLASS_FIELDS.MV.map((f) => f.key)).toEqual(expect.arrayContaining(['chassis_no', 'engine_no']));
  });

  it('shares one definition between classes that use the same key', () => {
    const keys = allClassFields().map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('only pre-fills fields of the same class with values that field accepts', () => {
    for (const [c, fields] of Object.entries(CLASS_FIELDS)) {
      for (const fl of fields.filter((x) => x.fills)) {
        const target = fields.find((x) => x.key === fl.fills!.key);
        expect(target, `${c}.${fl.key} fills ${fl.fills!.key}`).toBeDefined();
        for (const [from, to] of Object.entries(fl.fills!.values)) {
          expect(fl.options, `${c}.${fl.key}`).toContain(from);
          if (target!.options) expect(target!.options, `${c}.${target!.key}`).toContain(to);
        }
      }
    }
    const roadClass = CLASS_FIELDS.ROAD.find((x) => x.key === 'road_class')!;
    expect(roadClass.fills).toEqual({ key: 'road_surface', values: { A: 'Bitumen', B: 'Bitumen', C: 'Bitumen', D: 'Gravel', E: 'Earth' } });
    // The class comes first so the filled surface sits below it on the form.
    const keys = CLASS_FIELDS.ROAD.map((x) => x.key);
    expect(keys.indexOf('road_class')).toBeLessThan(keys.indexOf('road_surface'));
  });

  it('requires the mandatory fields only when asked, and says which are missing', () => {
    expect(() => parseClassAttrs('LAND', {}, true)).toThrow(/not valid/i);
    try { parseClassAttrs('LAND', {}, true); } catch (e: any) {
      expect(e.errors.map((x: any) => x.field).sort()).toEqual(['attrs.ownership_document', 'attrs.title_no']);
    }
    expect(parseClassAttrs('LAND', {}, false)).toEqual({});
  });

  it('cleans values and drops empty ones', () => {
    expect(parseClassAttrs('LAND', { title_no: '  KISUMU/1/23 ', ownership_document: 'Title deed', size_ha: '2.5', encumbrances: '' }, true))
      .toEqual({ title_no: 'KISUMU/1/23', ownership_document: 'Title deed', size_ha: 2.5 });
  });

  it('rejects other classes\' fields, bad options, negative numbers and bad dates', () => {
    expect(() => parseClassAttrs('LAND', { chassis_no: 'X' }, false)).toThrow();
    expect(() => parseClassAttrs('LAND', { ownership_status: 'Rented' }, false)).toThrow();
    expect(() => parseClassAttrs('LAND', { size_ha: -1 }, false)).toThrow();
    expect(() => parseClassAttrs('LAND', { registration_date: '12/03/2026' }, false)).toThrow();
    expect(() => parseClassAttrs('LAND', { registration_date: '2026-02-31' }, false)).toThrow(); // not a real day
    expect(parseClassAttrs('LAND', { registration_date: '2028-02-29' }, false)).toEqual({ registration_date: '2028-02-29' });
  });

  it('records chainage and start/end GPS for roads, and GPS for buildings and other fixed assets', () => {
    const keys = (c: string) => CLASS_FIELDS[c].map((x) => x.key);
    expect(keys('ROAD')).toEqual(expect.arrayContaining(['chainage_start', 'chainage_end', 'gps_start', 'gps_end']));
    expect(keys('RAIL')).toEqual(expect.arrayContaining(['gps_start', 'gps_end']));
    for (const c of ['LAND', 'BLDG', 'INFRA']) expect(keys(c), c).toContain('gps');
    for (const c of ['LAND', 'BLDG', 'INFRA', 'ROAD', 'RAIL']) {
      for (const fl of CLASS_FIELDS[c].filter((x) => x.key.startsWith('gps'))) expect(fl.type, `${c}.${fl.key}`).toBe('gps');
    }
  });

  it('reads GPS as latitude, longitude and stores it in one form', () => {
    expect(parseGps('-0.0917, 34.7680')).toBe('-0.0917, 34.768');
    expect(parseGps(' -0.09170123456 34.76795612 ')).toBe('-0.091701, 34.767956');
    expect(parseGps('+1.5,-2')).toBe('1.5, -2');
    for (const bad of ['', '34.7', '91, 34', '-0.09, 181', '0°05′S 34°45′E', 'abc, def', '1,2,3']) expect(parseGps(bad), bad).toBeNull();
    expect(parseClassAttrs('BLDG', { gps: '-0.0917,34.768' }, false)).toEqual({ gps: '-0.0917, 34.768' });
    expect(() => parseClassAttrs('BLDG', { gps: 'near the market' }, false)).toThrow(/not valid/i);
    expect(() => parseClassAttrs('ROAD', { gps_start: 12 }, false)).toThrow();
  });

  it('rejects free-text LAND gps, which used to be allowed (old values are moved by a migration)', () => {
    // Deliberate break: LAND gps was free text before it became a point.
    expect(() => parseClassAttrs('LAND', { gps: 'near the river' }, false)).toThrow(/not valid/i);
    expect(moveFreeTextGps({ gps: 'near the river', title_no: 'T/1' })).toEqual({ title_no: 'T/1', nearest_town: 'near the river' });
    expect(moveFreeTextGps({ gps: ' near the river ', nearest_town: 'Kisumu' })).toEqual({ nearest_town: 'Kisumu; near the river' });
    for (const keep of [{ gps: '-0.0917, 34.768' }, { gps: '' }, { title_no: 'T/1' }]) expect(moveFreeTextGps(keep), JSON.stringify(keep)).toBeNull();
  });

  it('checks the end chainage is not before the start', () => {
    expect(parseClassAttrs('ROAD', { chainage_start: '2.35', chainage_end: '14.8' }, false)).toEqual({ chainage_start: 2.35, chainage_end: 14.8 });
    expect(parseClassAttrs('ROAD', { chainage_start: 3, chainage_end: 3 }, false)).toEqual({ chainage_start: 3, chainage_end: 3 });
    try { parseClassAttrs('ROAD', { chainage_start: 5, chainage_end: 1 }, false); expect.unreachable(); } catch (e: any) {
      expect(e.errors).toEqual([{ field: 'attrs.chainage_end', message: expect.stringMatching(/before the start/) }]);
    }
  });

  it('keeps attrs another module wrote (e.g. source of a GRN draft)', () => {
    expect(parseClassAttrs('ICT', { source: { module: 'inventory' } }, true)).toEqual({ source: { module: 'inventory' } });
  });
});

describe('class-specific asset fields over the API', () => {
  let healthId: string;
  beforeAll(async () => { registerAssetHandlers(); await prepare(); healthId = await deptId('HEALTH'); });

  it('serves the field list and rejects a land registration without a title', async () => {
    const agent = await loginAs(DEMO.dasoHealth);
    const list = await agent.get('/api/v1/assets/class-fields');
    expect(list.status).toBe(200);
    expect(list.body.LAND.fields.find((f: any) => f.key === 'title_no').required).toBe(true);
    expect(list.body.LAND.standard.serialNo).toBeUndefined();

    const base = { docType: 'REG', ownerUnitId: healthId, classCode: 'LAND', description: 'Plot behind the dispensary', acquisitionCost: '1500000.00' };
    const bad = await agent.post('/api/v1/assets/registrations').send({ ...base, attrs: { size_ha: 2 } });
    expect(bad.status).toBe(400);

    const ok = await agent.post('/api/v1/assets/registrations').send({ ...base, attrs: { title_no: 'KISUMU/BLOCK 4/118', ownership_document: 'Title deed', size_ha: '2.5', ownership_status: 'Freehold' } });
    expect(ok.status).toBe(201);
    expect(ok.body.attrs).toMatchObject({ title_no: 'KISUMU/BLOCK 4/118', size_ha: 2.5 });

    const patched = await agent.patch(`/api/v1/assets/registrations/${ok.body.id}`).send({ rowVersion: ok.body.row_version, attrs: { title_no: 'KISUMU/BLOCK 4/119', ownership_document: 'Title deed' } });
    expect(patched.status).toBe(204);
    const after = await agent.get(`/api/v1/assets/registrations/${ok.body.id}`);
    expect(after.body.attrs.title_no).toBe('KISUMU/BLOCK 4/119');
  });

  it('carries the details onto the asset when the registration is posted, and reports can read them', async () => {
    const ctx = await ctxFor(DEMO.amuo);
    const reg = await db('assets.registration').insert({
      doc_type: 'REG', state: 'approved', owner_unit_id: healthId, class_code: 'MV', description: 'Ambulance KDD 001A',
      acquisition_cost: '6500000.00', acquisition_date: '2026-11-01', attrs: JSON.stringify({ registration_no: 'KDD 001A', chassis_no: 'CH-778' }), created_by: ctx.user.id,
    }).returning('*');
    const assetId = await db.transaction((trx) => postRegistration(trx, reg[0], ctx));
    const asset = await db('assets.asset').where({ id: assetId }).first();
    expect(asset.attrs).toMatchObject({ registration_no: 'KDD 001A', chassis_no: 'CH-778' });

    const rows = await db('assets.asset as a').whereRaw("a.attrs->>'chassis_no' = ?", ['CH-778']).count('* as n').first();
    expect(Number(rows!.n)).toBe(1);
  });

  it('moves free-text gps on open LAND registrations into nearest town, so they can be submitted again', async () => {
    const officer = await loginAs(DEMO.dasoHealth);
    const uid = (await ctxFor(DEMO.dasoHealth)).user.id;
    const attrs = { title_no: 'KISUMU/BLOCK 9/1', ownership_document: 'Title deed', gps: 'near the river' };
    const [draft] = await db('assets.registration').insert({
      doc_type: 'REG', state: 'draft', owner_unit_id: healthId, class_code: 'LAND', description: 'Old draft plot', acquisition_cost: '100000.00',
      attrs: JSON.stringify(attrs), created_by: uid,
    }).returning('*');
    const [posted] = await db('assets.registration').insert({
      doc_type: 'REG', state: 'posted', owner_unit_id: healthId, class_code: 'LAND', description: 'Old posted plot', acquisition_cost: '100000.00',
      attrs: JSON.stringify(attrs), created_by: uid,
    }).returning('*');
    expect((await officer.post(`/api/v1/workflow/documents/REG/${draft.id}/submit`).set('Idempotency-Key', 'cf-gps-1').send({})).status).toBe(400);

    await moveLandGpsText(db);

    const fixed = await db('assets.registration').where({ id: draft.id }).first();
    expect(fixed.attrs).toEqual({ title_no: 'KISUMU/BLOCK 9/1', ownership_document: 'Title deed', nearest_town: 'near the river' });
    expect((await db('assets.registration').where({ id: posted.id }).first()).attrs.gps).toBe('near the river');
    expect((await officer.post(`/api/v1/workflow/documents/REG/${draft.id}/submit`).set('Idempotency-Key', 'cf-gps-2').send({})).status).toBeLessThan(300);
  });

  it('will not submit a registration whose mandatory class details are missing (e.g. a draft raised by a GRN)', async () => {
    const officer = await loginAs(DEMO.dasoHealth);
    const [draft] = await db('assets.registration').insert({
      doc_type: 'REG', state: 'draft', owner_unit_id: healthId, class_code: 'MV', description: 'GRN draft vehicle', acquisition_cost: '4000000.00',
      attrs: JSON.stringify({ source: { module: 'inventory' } }), created_by: (await ctxFor(DEMO.dasoHealth)).user.id,
    }).returning('*');
    const blocked = await officer.post(`/api/v1/workflow/documents/REG/${draft.id}/submit`).set('Idempotency-Key', 'cf-sub-1').send({});
    expect(blocked.status).toBe(400);
    expect(JSON.stringify(blocked.body)).toContain('registration_no');

    const fixed = await officer.patch(`/api/v1/assets/registrations/${draft.id}`).send({ rowVersion: draft.row_version, attrs: { registration_no: 'KDD 1A' } });
    expect(fixed.status).toBe(204);
    expect((await officer.post(`/api/v1/workflow/documents/REG/${draft.id}/submit`).set('Idempotency-Key', 'cf-sub-2').send({})).status).toBeLessThan(300);
  });
});
