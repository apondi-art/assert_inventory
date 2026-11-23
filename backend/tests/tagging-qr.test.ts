import { describe, it, expect, beforeAll } from 'vitest';
import { db, deptId, loginAs, DEMO, prepare, ctxFor } from './helpers.js';
import { postRegistration } from '../src/modules/assets/assets.service.js';
import { issueTag, scanUrl } from '../src/modules/tagging/tagging.service.js';
import { registerAssetHandlers } from '../src/modules/assets/handlers.js';

describe('tag QR code and label', () => {
  let healthId: string;
  beforeAll(async () => { registerAssetHandlers(); await prepare(); healthId = await deptId('HEALTH'); });

  it('issues a tag whose QR is a link, serves the QR image and label details, and records a print', async () => {
    const ctx = await ctxFor(DEMO.amuo);
    const [reg] = await db('assets.registration').insert({ doc_type: 'REG', state: 'approved', owner_unit_id: healthId, class_code: 'ICT', description: 'QR test laptop', acquisition_cost: '90000.00', created_by: ctx.user.id }).returning('*');
    const assetId = await db.transaction((trx) => postRegistration(trx, reg, ctx));
    const tag = await db.transaction((trx) => issueTag(trx, assetId, null, ctx));
    expect(tag.qr_data).toBe(scanUrl(tag.tag_code));
    expect(tag.qr_data).toMatch(/\/t\/KSM-ICT-/);

    const agent = await loginAs(DEMO.amuo);
    const qr = await agent.get(`/api/v1/tagging/tags/${tag.id}/qr.svg`);
    expect(qr.status).toBe(200);
    expect(qr.headers['content-type']).toContain('image/svg+xml');
    expect(String(qr.text ?? qr.body)).toContain('<svg');

    const label = await agent.get(`/api/v1/tagging/tags/${tag.id}`);
    expect(label.body).toMatchObject({ tag_code: tag.tag_code, description: 'QR test laptop', scan_url: tag.qr_data });

    const scan = await agent.get(`/api/v1/tagging/tags/scan/${tag.tag_code}`);
    expect(scan.body.id).toBe(assetId);

    expect((await agent.post(`/api/v1/tagging/tags/${tag.id}/printed`).send({})).status).toBe(204);
    const history = await agent.get(`/api/v1/assets/assets/${assetId}/history`);
    expect(history.status, JSON.stringify(history.body).slice(0, 300)).toBe(200);
    const titles = history.body.map((e: any) => e.title);
    expect(titles).toContain('Tag label printed');
    expect((await loginAs(DEMO.dasoHealth).then((a) => a.post(`/api/v1/tagging/tags/${tag.id}/printed`).send({}))).status).toBe(403);

    // another department cannot read the tag, its QR, resolve a scan, or log a print against it
    const water = await loginAs(DEMO.dasoWater);
    expect((await water.get(`/api/v1/tagging/tags/${tag.id}`)).status).toBe(404);
    expect((await water.get(`/api/v1/tagging/tags/${tag.id}/qr.svg`)).status).toBe(404);
    expect((await water.get(`/api/v1/tagging/tags/scan/${tag.tag_code}`)).body).toBeFalsy();
    const waterOfficerWithTagRights = await loginAs(DEMO.hamu); // county-wide, may print
    expect((await waterOfficerWithTagRights.post(`/api/v1/tagging/tags/${tag.id}/printed`).send({})).status).toBe(204);
  });
});
